import { useState } from "react";
import { createFileRoute, Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCheck,
  Crown,
  Flag,
  Lock,
  LogOut,
  MapPin,
  MessageSquareText,
  Play,
  Share2,
  Star,
  Trophy,
  Pencil,
  ClipboardList,
  Wallet,
  Ban,
  Clock,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAvatarUrl } from "@/hooks/use-avatar";
import { usePerfil, useSession } from "@/hooks/use-session";
import { useVoltar } from "@/hooks/use-voltar";
import { Button } from "@/components/ui/button";
import { AoVivoNoCard, contarAvaliados, rotuloDoQueFalta } from "@/components/goating/match-card";
import { DestaqueDoMvp } from "@/components/goating/destaque-mvp";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { podeGerirPelada } from "@/lib/placar/dados";
import { FolhaCobranca } from "@/components/goating/chat/folha-cobranca";
import { tierPorNome } from "@/lib/tiers";
import { destinosDoLocal } from "@/lib/local";
import { TierBadge } from "@/components/goating/tier-badge";
import { SeloPremium } from "@/components/goating/selo-premium";
import { ehPremium } from "@/lib/premium";
import { origemDoSite } from "@/lib/site";
import { TourDaPelada } from "@/components/goating/tutorial/tours-da-pelada";
import {
  JANELA_AVALIACAO_TEXTO,
  chamarPraAvaliar,
  fimDaJanela as fimDaJanelaDe,
  janelaAberta,
} from "@/lib/janela-avaliacao";

export const Route = createFileRoute("/pelada/$id")({
  ssr: false,
  // ?avaliacoes=1 (aviso "N pessoas te avaliaram"): abre direto a folha de quem te avaliou
  validateSearch: (search: Record<string, unknown>): { avaliacoes?: boolean | undefined } => ({
    avaliacoes: search["avaliacoes"] === 1 || search["avaliacoes"] === "1" ? true : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Detalhes da pelada · Goating" },
      {
        name: "description",
        content: "Veja os confirmados, entre na pelada e avalie os jogadores depois do jogo.",
      },
      { property: "og:title", content: "Detalhes da pelada · Goating" },
      {
        property: "og:description",
        content: "Confirmados, local, horário e avaliação pós-jogo da sua pelada.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DetalhePelada,
  errorComponent: () => <Aviso texto="Não conseguimos carregar essa pelada." />,
  notFoundComponent: () => <Aviso texto="Essa pelada não existe mais." />,
});

function Aviso({ texto }: { texto: string }) {
  return (
    <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm text-muted-foreground">{texto}</p>
      <Button asChild>
        <Link to="/">Voltar ao feed</Link>
      </Button>
    </div>
  );
}

type Participante = {
  id: string;
  user_id: string;
  status: string;
  nome: string;
  overall: number | string | null;
  tier_reconhecido: string | null;
  foto: string | null;
  premium: boolean;
};

function iniciais(nome: string) {
  return nome
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function dataLonga(data: string, horario: string, horarioFim?: string | null) {
  const d = new Date(`${data}T${horario}`);
  const faixa = horarioFim
    ? `${horario.slice(0, 5)} às ${horarioFim.slice(0, 5)}`
    : horario.slice(0, 5);
  return (
    d.toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "long",
    }) + ` · ${faixa}`
  );
}

function DetalhePelada() {
  const { id } = useParams({ from: "/pelada/$id" });
  const { avaliacoes: abrirAvaliacoes } = useSearch({ from: "/pelada/$id" });
  const { userId, carregando } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // convidado (entrou pelo link, sem conta) joga mas não avalia
  const souConvidado = usePerfil(userId).data?.eh_convidado === true;

  const voltar = useVoltar(() => void navigate({ to: "/", replace: true }));
  const [ocupado, setOcupado] = useState(false);
  const [cobrando, setCobrando] = useState(false);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const [tirando, setTirando] = useState<{ userId: string; nome: string } | null>(null);
  const [escolhendoRota, setEscolhendoRota] = useState(false);

  const consulta = useQuery({
    queryKey: ["pelada", id, userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data: pelada, error } = await supabase
        .from("matches")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!pelada) return null;

      const [{ data: parts }, { data: convite }, { data: minhasAvaliacoes }, { data: elenco }] =
        await Promise.all([
          supabase.from("match_participants").select("id, user_id, status").eq("match_id", id),
          supabase
            .from("match_invite_links")
            .select("token")
            .eq("match_id", id)
            .eq("ativo", true)
            .maybeSingle(),
          supabase
            .from("evaluations")
            .select("avaliado_id")
            .eq("match_id", id)
            .eq("avaliador_id", userId!),
          supabase
            .from("match_players")
            .select("member_id, time, crew_members(nome, user_id)")
            .eq("match_id", id)
            .order("ordem"),
        ]);
      const podeGerir = await podeGerirPelada(pelada, userId!);

      const ids = [...new Set([...(parts ?? []).map((p) => p.user_id), pelada.organizador_id])];
      const { data: perfis } = await supabase
        .from("profiles")
        .select("id, nome_exibicao, overall, tier_reconhecido, foto_url, plano, premium_ate")
        .in("id", ids);

      const lista: Participante[] = (parts ?? []).map((p) => {
        const perfil = (perfis ?? []).find((x) => x.id === p.user_id);
        return {
          id: p.id,
          user_id: p.user_id,
          status: p.status,
          nome: perfil?.nome_exibicao ?? "Jogador",
          overall: perfil?.overall ?? null,
          tier_reconhecido: perfil?.tier_reconhecido ?? null,
          foto: perfil?.foto_url ?? null,
          premium: ehPremium(perfil),
        };
      });

      return {
        pelada,
        podeGerir,
        participantes: lista,
        organizador: (perfis ?? []).find((x) => x.id === pelada.organizador_id) ?? null,
        token: convite?.token ?? null,
        avaliadosPorMim: (minhasAvaliacoes ?? []).map((a) => a.avaliado_id),
        timesMontados:
          new Set((elenco ?? []).flatMap((j) => (j.time === null ? [] : [j.time]))).size >= 2,
        // quem o organizador colocou no elenco e não confirmou pelo app (lista colada, sem conta...)
        adicionados: (elenco ?? [])
          .filter(
            (j) =>
              !j.crew_members?.user_id ||
              !(parts ?? []).some(
                (x) => x.user_id === j.crew_members?.user_id && x.status === "aprovado",
              ),
          )
          .map((j) => ({ id: j.member_id, nome: j.crew_members?.nome ?? "Jogador" }))
          .sort((a, b) => a.nome.localeCompare(b.nome)),
      };
    },
  });

  if (carregando || consulta.isLoading) {
    return (
      <div className="app-shell space-y-3 p-4">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">Entre na sua conta para ver essa pelada.</p>
        <Button asChild>
          <Link to="/auth">Entrar no Goating</Link>
        </Button>
      </div>
    );
  }

  if (!consulta.data) return <Aviso texto="Essa pelada não existe mais." />;

  const {
    pelada,
    podeGerir,
    participantes,
    organizador,
    token,
    avaliadosPorMim,
    timesMontados,
    adicionados,
  } = consulta.data;
  const souOrganizador = pelada.organizador_id === userId;
  const aprovados = participantes.filter((p) => p.status === "aprovado");
  const pendentes = participantes.filter((p) => p.status === "pendente");
  const eu = participantes.find((p) => p.user_id === userId);
  const lotado = aprovados.length >= pelada.quantidade_vagas;
  const finalizada = pelada.status === "finalizada";
  const emAndamento = pelada.status === "em_andamento";
  const cancelada = pelada.status === "cancelada";
  const temPlacar = !!pelada.placar_finalizado_em;
  const destinos = destinosDoLocal(pelada);
  // finalizar só faz sentido depois que a pelada começou
  const jaComecou = new Date(`${pelada.data}T${pelada.horario}`).getTime() <= Date.now();
  // passou do horário e ninguém iniciou o placar nem finalizou: espera o organizador decidir
  const pendente = pelada.status === "agendada" && jaComecou;
  const dentroDaJanela = janelaAberta(pelada);
  const avaliados = contarAvaliados(participantes, avaliadosPorMim, userId);
  const jaAvaliei = avaliados.total > 0 && avaliados.feitos === avaliados.total;
  const fimDaJanela = fimDaJanelaDe(pelada);
  const fimDaJanelaTexto = fimDaJanela
    ? `${fimDaJanela.toDateString() === new Date().toDateString() ? "hoje" : "amanhã"} às ${fimDaJanela.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
    : null;
  const linkConvite = token ? `${origemDoSite()}/p/${token}` : null;

  async function atualizar() {
    await queryClient.invalidateQueries({ queryKey: ["pelada", id] });
    await queryClient.invalidateQueries({ queryKey: ["feed"] });
  }

  async function entrar() {
    setOcupado(true);
    const { error } = await supabase.from("match_participants").insert({
      match_id: id,
      user_id: userId!,
      status: pelada.tipo === "aberta" ? "aprovado" : "pendente",
    });
    setOcupado(false);
    if (error) {
      toast.error("Não deu pra entrar. A pelada pode ter lotado.");
      return;
    }
    toast.success(pelada.tipo === "aberta" ? "Você está dentro!" : "Solicitação enviada.");
    await atualizar();
  }

  async function sair() {
    setOcupado(true);
    const { error } = await supabase.from("match_participants").delete().eq("id", eu!.id);
    setOcupado(false);
    if (error) {
      toast.error("Não deu pra sair da pelada.");
      return;
    }
    toast.success("Você saiu da pelada.");
    await atualizar();
  }

  async function decidir(participanteId: string, status: "aprovado" | "recusado") {
    setOcupado(true);
    const { error } =
      status === "aprovado"
        ? await supabase.from("match_participants").update({ status }).eq("id", participanteId)
        : await supabase.from("match_participants").delete().eq("id", participanteId);
    setOcupado(false);
    if (error) {
      toast.error("Não deu pra atualizar esse jogador.");
      return;
    }
    await atualizar();
  }

  /** Tira da pelada quem confirmou e depois avisou que não vai (presença e elenco). */
  async function tirarDaPelada(userId: string) {
    setOcupado(true);
    const { error } = await supabase.rpc("tirar_da_pelada", { p_match_id: id, p_user_id: userId });
    setOcupado(false);
    if (error) {
      toast.error(
        /[áéíóúãõç]/i.test(error.message) ? error.message : "Não deu pra tirar esse jogador.",
      );
      return;
    }
    toast.success("Saiu da pelada.");
    setTirando(null);
    await atualizar();
  }

  /** Cancela em vez de apagar: a pelada fica no histórico como cancelada e não conta. */
  async function cancelar() {
    setOcupado(true);
    const { error } = await supabase.from("matches").update({ status: "cancelada" }).eq("id", id);
    setOcupado(false);
    if (error) {
      toast.error(
        /[áéíóúãõç]/i.test(error.message) ? error.message : "Não deu pra cancelar a pelada.",
      );
      return;
    }
    setConfirmandoApagar(false);
    toast.success("Pelada cancelada. Quem confirmou recebe o aviso.");
    await atualizar();
    await queryClient.invalidateQueries({ queryKey: ["turma"] });
    await queryClient.invalidateQueries({ queryKey: ["minhas-turmas-resumo"] });
  }

  async function finalizar() {
    setOcupado(true);
    const { data: finalizou, error } = await supabase
      .from("matches")
      .update({ status: "finalizada" })
      .eq("id", id)
      .select("avaliacao_ate")
      .maybeSingle();
    setOcupado(false);
    if (error) {
      // as recusas do banco já vêm em português e dizem o motivo (ex.: ainda não deu o horário)
      toast.error(
        /[áéíóúãõç]/i.test(error.message) ? error.message : "Não deu pra finalizar a pelada.",
      );
      return;
    }
    // o fim da janela vem do banco (as horas que a turma escolheu)
    const ate = finalizou?.avaliacao_ate
      ? new Date(finalizou.avaliacao_ate).toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;
    toast.success(
      ate
        ? `Pelada finalizada! Todo mundo pode avaliar até ${ate}.`
        : `Pelada finalizada! Agora todo mundo pode avaliar por ${JANELA_AVALIACAO_TEXTO}.`,
    );
    await atualizar();
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header
        className={cn(
          "px-4 pt-4 pb-5",
          finalizada ? "bg-neutral-900" : cancelada ? "bg-neutral-600" : "bg-primary",
        )}
      >
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Voltar" onClick={voltar}>
            <ArrowLeft className="size-5 text-primary-foreground" />
          </button>
          {finalizada ? (
            <span className="flex items-center gap-1 text-xs font-bold tracking-wide text-destructive uppercase">
              <Flag className="size-3.5" /> Pelada finalizada
            </span>
          ) : cancelada ? (
            <span className="flex items-center gap-1 text-xs font-bold tracking-wide text-white/80 uppercase">
              <Ban className="size-3.5" /> Pelada cancelada
            </span>
          ) : pendente ? (
            <span className="flex items-center gap-1 text-xs font-bold tracking-wide text-tier-ouro uppercase">
              <Clock className="size-3.5" /> Pendente · ninguém iniciou ainda
            </span>
          ) : (
            <span className="text-xs font-semibold tracking-wide text-mint uppercase">
              {pelada.tipo === "aberta" ? "Pelada aberta" : "Pelada fechada"}
            </span>
          )}
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-primary-foreground">{pelada.titulo}</h1>
        <p className={cn("mt-1 text-sm", finalizada ? "text-primary-foreground/60" : "text-mint")}>
          por {organizador?.nome_exibicao ?? "organizador"}
        </p>
      </header>

      <div className="space-y-4 p-4">
        <div className="divide-y divide-border rounded-2xl bg-card shadow-[var(--shadow-card)]">
          <p className="flex items-center gap-2 px-4 py-3 text-sm text-foreground">
            <CalendarDays className="size-4 text-muted-foreground" />
            <span className="capitalize">
              {dataLonga(pelada.data, pelada.horario, pelada.horario_fim)}
            </span>
          </p>
          {/* tocar no local abre a rota: direto no link do organizador, ou escolhendo Maps/Waze */}
          <button
            type="button"
            onClick={() => {
              if (destinos.direto) window.open(destinos.direto, "_blank", "noopener,noreferrer");
              else setEscolhendoRota(true);
            }}
            className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-foreground active:bg-secondary/60"
          >
            <MapPin className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              {pelada.local} · {pelada.cidade}
            </span>
            <span className="shrink-0 text-xs font-semibold text-primary">Como chegar</span>
          </button>
          <p className="flex items-center gap-2 px-4 py-3 text-sm text-foreground">
            {finalizada ? (
              <Flag className="size-4 text-destructive" />
            ) : pelada.tipo === "aberta" ? (
              <Check className="size-4 text-muted-foreground" />
            ) : (
              <Lock className="size-4 text-muted-foreground" />
            )}
            {aprovados.length}/{pelada.quantidade_vagas} {finalizada ? "jogaram" : "confirmados"}
          </p>
          {pelada.descricao && (
            <div className="flex gap-2 px-4 py-3 text-sm text-foreground">
              <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <p className="min-w-0 break-words whitespace-pre-line">{pelada.descricao}</p>
            </div>
          )}
        </div>

        {/* o MVP só existe depois que a janela de avaliação fecha: antes disso ele mudaria a cada nota */}
        {finalizada && dentroDaJanela && aprovados.length > 1 ? (
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3">
            <Crown className="size-4 shrink-0 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              O MVP sai {fimDaJanelaTexto ?? "em breve"}, quando fecharem as avaliações.
            </p>
          </div>
        ) : finalizada && pelada.mvp_id ? (
          <DestaqueDoMvp
            abrirAvaliacoes={!!abrirAvaliacoes}
            matchId={id}
            mvpId={pelada.mvp_id}
            pelada={{
              titulo: pelada.titulo,
              data: pelada.data,
              crew_id: pelada.crew_id,
              temPlacar,
            }}
          />
        ) : null}

        {temPlacar && (
          <Button
            asChild
            variant={
              dentroDaJanela && eu?.status === "aprovado" && aprovados.length > 1 && !jaAvaliei
                ? "outline"
                : "default"
            }
            className="w-full"
          >
            <Link to="/pelada/$id/resumo" params={{ id }}>
              <Trophy className="mr-2 size-4" /> Ver placar e artilharia
            </Link>
          </Button>
        )}

        {pelada.crew_id && (
          <Button asChild variant="outline" className="w-full">
            <Link to="/turma/$id" params={{ id: pelada.crew_id }}>
              <Trophy className="mr-2 size-4" /> Ranking da turma
            </Link>
          </Button>
        )}

        {!finalizada && linkConvite && (souOrganizador || eu?.status === "aprovado") && (
          <Button
            variant="outline"
            className="w-full"
            data-tour="pelada-convite"
            onClick={() => {
              void navigator.clipboard.writeText(linkConvite);
              toast.success("Link de convite copiado!");
            }}
          >
            <Share2 className="mr-2 size-4" /> Copiar link de convite
          </Button>
        )}

        {!finalizada && souOrganizador && pendentes.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-bold text-foreground">
              Pedidos para entrar ({pendentes.length})
            </h2>
            <div className="space-y-2">
              {pendentes.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-[var(--shadow-card)]"
                >
                  <Avatar nome={p.nome} foto={p.foto} />
                  <span className="flex-1 text-sm font-semibold text-foreground">{p.nome}</span>
                  <button
                    aria-label={`Recusar ${p.nome}`}
                    disabled={ocupado}
                    onClick={() => decidir(p.id, "recusado")}
                    className="flex size-8 items-center justify-center rounded-lg bg-secondary"
                  >
                    <X className="size-4" />
                  </button>
                  <button
                    aria-label={`Aprovar ${p.nome}`}
                    disabled={ocupado || lotado}
                    onClick={() => decidir(p.id, "aprovado")}
                    className="flex size-8 items-center justify-center rounded-lg bg-mint text-mint-foreground"
                  >
                    <Check className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section data-tour="pelada-confirmados">
          <h2 className="mb-2 text-sm font-bold text-foreground">
            {finalizada ? "Jogaram" : "Confirmados"} ({aprovados.length})
          </h2>
          <div className="space-y-2">
            {aprovados.length === 0 && (
              <p className="text-sm text-muted-foreground">Ninguém confirmado ainda.</p>
            )}
            {aprovados.map((p) => {
              const tier = tierPorNome(p.tier_reconhecido);
              const ehMvp = !dentroDaJanela && pelada.mvp_id === p.user_id;
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-[var(--shadow-card)]"
                >
                  <Avatar nome={p.nome} foto={p.foto} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <TierBadge tier={tier} overall={p.overall} size={18} />
                      <span className="truncate">{p.nome}</span>
                      {p.premium && <SeloPremium />}
                      {p.user_id === pelada.organizador_id && (
                        <span className="shrink-0 text-[10px] font-bold text-muted-foreground">
                          ORG
                        </span>
                      )}
                    </p>
                    {tier && (
                      // a cor do tier é clara demais pra texto em fundo branco (Lendário é
                      // quase branco): o texto leva a mesma cor, só que escurecida
                      <span
                        className="mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          background: `color-mix(in oklch, ${tier.destaque} 18%, transparent)`,
                          color: `color-mix(in oklch, ${tier.destaque} 55%, black)`,
                        }}
                      >
                        {tier.nome}
                      </span>
                    )}
                  </div>
                  {ehMvp && (
                    <span title="MVP da partida">
                      <Crown className="size-4 text-tier-ouro" />
                    </span>
                  )}
                  {podeGerir && !finalizada && p.user_id !== pelada.organizador_id && (
                    <button
                      type="button"
                      aria-label={`Tirar ${p.nome} da pelada`}
                      disabled={ocupado}
                      onClick={() => setTirando({ userId: p.user_id, nome: p.nome })}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {adicionados.length > 0 && (
          <section>
            <h2 className="mb-1 text-sm font-bold text-foreground">
              Adicionados pelo organizador ({adicionados.length})
            </h2>
            <p className="mb-2 text-xs text-muted-foreground">
              Estão no elenco do dia sem ter confirmado pelo app.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {adicionados.map((j) => (
                <span
                  key={j.id}
                  className="rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-[var(--shadow-card)]"
                >
                  {j.nome}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* pelada da turma ainda por vir: o organizador ou ADM manda a lista no chat da turma */}
        {podeGerir && pelada.crew_id && pelada.status === "agendada" && !jaComecou && (
          <Button
            variant="outline"
            className="w-full"
            data-tour="pelada-lista-chat"
            disabled={ocupado}
            onClick={async () => {
              setOcupado(true);
              const { error } = await supabase.rpc("enviar_lista", { p_match_id: id });
              setOcupado(false);
              if (error) {
                toast.error(
                  /rolando|começou/.test(error.message)
                    ? error.message
                    : "Não deu pra mandar a lista no chat.",
                );
                return;
              }
              toast.success("Lista mandada no chat da turma.");
              // vai direto pro chat: dá pra ver a lista e evita mandar duas vezes
              void navigate({ to: "/turma/$id/chat", params: { id: pelada.crew_id! } });
            }}
          >
            <ClipboardList className="mr-2 size-4" /> Mandar lista no chat da turma
          </Button>
        )}

        {/* pelada da turma que já terminou: o organizador ou ADM cobra no chat da turma */}
        {podeGerir && pelada.crew_id && finalizada && (
          <Button variant="outline" className="w-full" onClick={() => setCobrando(true)}>
            <Wallet className="mr-2 size-4" /> Cobrar no chat da turma
          </Button>
        )}
        {cobrando && pelada.crew_id && (
          <FolhaCobranca crewId={pelada.crew_id} matchId={id} onFechar={() => setCobrando(false)} />
        )}

        {/* bola rolando: placar ao vivo pra todo mundo; tocar abre a tela do ao vivo */}
        {emAndamento && <AoVivoNoCard matchId={id} />}

        {/* passou da hora e ninguém iniciou: o organizador decide se rolou */}
        {pendente && podeGerir && (
          <div className="rounded-2xl border border-tier-ouro/40 bg-tier-ouro/10 p-4 text-sm">
            <p className="font-extrabold text-foreground">A pelada rolou?</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Já passou do horário e ninguém iniciou. Se rolou, inicie a partida ou finalize sem
              placar. Se não rolou, cancele. Sem nada disso, ela é cancelada sozinha quando acabar o
              tempo de avaliação depois do horário de fim, e não conta pra ninguém.
            </p>
          </div>
        )}

        {podeGerir && (pelada.status === "agendada" || emAndamento) && (
          <div className="flex items-center justify-center gap-6">
            {podeGerir && pelada.status === "agendada" && (
              <Link
                to="/pelada/$id/editar"
                params={{ id }}
                className="flex items-center gap-1.5 py-2 text-xs font-semibold text-primary"
              >
                <Pencil className="size-3.5" /> Editar pelada
              </Link>
            )}
            <button
              type="button"
              onClick={() => setConfirmandoApagar(true)}
              className="flex items-center gap-1.5 py-2 text-xs font-semibold text-destructive"
            >
              <Ban className="size-3.5" /> Cancelar pelada
            </button>
          </div>
        )}
      </div>

      {podeGerir && pelada.status === "agendada" && <TourDaPelada />}
      <div
        data-tour="pelada-acoes"
        className="sticky bottom-0 mt-auto space-y-2 border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]"
      >
        {finalizada && podeGerir && temPlacar && (
          <Button asChild variant="outline" className="w-full">
            <Link to="/pelada/$id/placar" params={{ id }}>
              <Pencil className="mr-2 size-4" /> Editar gols e assistências
            </Link>
          </Button>
        )}
        {finalizada && dentroDaJanela && podeGerir && aprovados.length > 1 && (
          <Button
            variant="outline"
            className="w-full"
            onClick={async () => {
              const resultado = await chamarPraAvaliar(pelada);
              if (resultado === "copiado") toast.success("Mensagem copiada. Cola no grupo!");
            }}
          >
            <Share2 className="mr-2 size-4" /> Chamar a galera pra avaliar
          </Button>
        )}
        {cancelada ? (
          <p className="text-center text-xs text-muted-foreground">
            Essa pelada foi cancelada. Fica no histórico e não conta pra ninguém.
          </p>
        ) : finalizada ? (
          dentroDaJanela && eu?.status === "aprovado" && souConvidado ? (
            <p className="text-center text-xs text-muted-foreground">
              Pra avaliar a galera você precisa de uma conta. Convidado só joga.
            </p>
          ) : dentroDaJanela && eu?.status === "aprovado" && aprovados.length > 1 && jaAvaliei ? (
            <>
              <p className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-primary">
                <CheckCheck className="size-4" />
                Você já avaliou todo mundo
                {fimDaJanelaTexto ? ` · dá pra revisar até ${fimDaJanelaTexto}` : ""}
              </p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() =>
                  navigate({ to: "/pelada/$id/avaliar", params: { id }, search: { de: "pelada" } })
                }
              >
                Revisar minhas notas
              </Button>
            </>
          ) : dentroDaJanela &&
            eu?.status === "aprovado" &&
            aprovados.length > 1 &&
            avaliados.feitos > 0 ? (
            <>
              <p className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-primary">
                <CheckCheck className="size-4" />
                Você avaliou {avaliados.feitos} de {avaliados.total}
                {fimDaJanelaTexto ? ` · dá pra avaliar até ${fimDaJanelaTexto}` : ""}
              </p>
              <Button
                className="w-full"
                onClick={() =>
                  navigate({ to: "/pelada/$id/avaliar", params: { id }, search: { de: "pelada" } })
                }
              >
                <Star className="mr-2 size-4" />{" "}
                {rotuloDoQueFalta(avaliados.total - avaliados.feitos)}
              </Button>
            </>
          ) : dentroDaJanela && eu?.status === "aprovado" && aprovados.length > 1 ? (
            <Button
              className="w-full"
              onClick={() =>
                navigate({ to: "/pelada/$id/avaliar", params: { id }, search: { de: "pelada" } })
              }
            >
              <Star className="mr-2 size-4" /> Avaliar jogadores
            </Button>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              {dentroDaJanela ? "Só quem jogou pode avaliar." : "A janela de avaliações já fechou."}
            </p>
          )
        ) : podeGerir ? (
          <>
            {timesMontados ? (
              <div className="flex gap-2">
                <Button asChild variant="outline" className="flex-[3]">
                  <Link to="/pelada/$id/times" params={{ id }}>
                    <Users className="mr-2 size-4" /> Jogadores e times
                  </Link>
                </Button>
                <Button asChild className="flex-[4]">
                  <Link to="/pelada/$id/placar" params={{ id }}>
                    <Play className="mr-2 size-4" />{" "}
                    {emAndamento ? "Voltar pro placar" : "Iniciar partida"}
                  </Link>
                </Button>
              </div>
            ) : (
              <>
                <Button asChild className="w-full">
                  <Link to="/pelada/$id/times" params={{ id }}>
                    <Users className="mr-2 size-4" /> Revisar e iniciar
                  </Link>
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Lá você adiciona jogadores, monta os times e inicia quando quiser.
                </p>
              </>
            )}
            {jaComecou ? (
              <Button variant="ghost" className="w-full" disabled={ocupado} onClick={finalizar}>
                <Flag className="mr-2 size-4" /> Finalizar sem placar
              </Button>
            ) : (
              <p className="text-center text-xs text-muted-foreground">
                Dá pra finalizar a partir do horário da pelada ({pelada.horario.slice(0, 5)}).
              </p>
            )}
          </>
        ) : eu?.status === "aprovado" ? (
          <Button variant="outline" className="w-full" disabled={ocupado} onClick={sair}>
            <LogOut className="mr-2 size-4" /> Sair da pelada
          </Button>
        ) : eu?.status === "pendente" ? (
          <Button variant="outline" className="w-full" disabled={ocupado} onClick={sair}>
            Cancelar solicitação
          </Button>
        ) : emAndamento ? (
          <Button asChild className="w-full">
            <Link to="/pelada/$id/ao-vivo" params={{ id }}>
              Acompanhar ao vivo
            </Link>
          </Button>
        ) : lotado ? (
          <Button disabled className="w-full">
            Lotado
          </Button>
        ) : (
          <Button className="w-full" disabled={ocupado} onClick={entrar}>
            {pelada.tipo === "aberta" ? "Entrar na pelada" : "Solicitar entrada"}
          </Button>
        )}
      </div>

      {escolhendoRota && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEscolhendoRota(false);
          }}
        >
          <div
            role="dialog"
            aria-label="Como chegar"
            className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
          >
            <h2 className="text-lg font-extrabold text-foreground">Como chegar</h2>
            <p className="text-sm text-muted-foreground">
              {pelada.local} · {pelada.cidade}
              {!pelada.local_link &&
                ". O organizador não marcou o ponto: a busca é pelo nome do local."}
            </p>
            {destinos.maps && (
              <Button asChild className="w-full">
                <a
                  href={destinos.maps}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setEscolhendoRota(false)}
                >
                  Abrir no Google Maps
                </a>
              </Button>
            )}
            {destinos.waze && (
              <Button asChild variant="outline" className="w-full">
                <a
                  href={destinos.waze}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setEscolhendoRota(false)}
                >
                  Abrir no Waze
                </a>
              </Button>
            )}
            <Button variant="ghost" className="w-full" onClick={() => setEscolhendoRota(false)}>
              Fechar
            </Button>
          </div>
        </div>
      )}

      {tirando && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
          onClick={(e) => {
            if (e.target === e.currentTarget && !ocupado) setTirando(null);
          }}
        >
          <div
            role="dialog"
            aria-label="Tirar da pelada"
            className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
          >
            <h2 className="text-lg font-extrabold text-foreground">
              Tirar {tirando.nome} da pelada?
            </h2>
            <p className="text-sm text-muted-foreground">
              Sai da lista de confirmados e dos times de hoje. Continua na turma, e pode confirmar
              de novo se mudar de ideia.
            </p>
            <Button
              variant="destructive"
              className="w-full"
              disabled={ocupado}
              onClick={() => void tirarDaPelada(tirando.userId)}
            >
              {ocupado ? "Tirando…" : "Tirar da pelada"}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              disabled={ocupado}
              onClick={() => setTirando(null)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {confirmandoApagar && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
          onClick={(e) => {
            if (e.target === e.currentTarget && !ocupado) setConfirmandoApagar(false);
          }}
        >
          <div
            role="dialog"
            aria-label="Cancelar pelada"
            className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
          >
            <h2 className="text-lg font-extrabold text-foreground">Cancelar essa pelada?</h2>
            <p className="text-sm text-muted-foreground">
              Ela fica no histórico como cancelada e não conta pra ninguém: nada de gols, vitórias,
              XP ou avaliação desse dia. Quem confirmou recebe o aviso. Não dá pra desfazer.
            </p>
            <p className="text-xs text-muted-foreground">
              Se for uma pelada recorrente, só esta data é cancelada.
            </p>
            <Button
              variant="destructive"
              className="w-full"
              disabled={ocupado}
              onClick={() => void cancelar()}
            >
              {ocupado ? "Cancelando…" : "Cancelar pelada"}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              disabled={ocupado}
              onClick={() => setConfirmandoApagar(false)}
            >
              Manter
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Avatar({ nome, foto }: { nome: string; foto: string | null }) {
  const url = useAvatarUrl(foto);
  if (url) {
    return <img src={url} alt="" className="size-9 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
      {iniciais(nome)}
    </span>
  );
}
