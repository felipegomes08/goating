import { useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  Image as ImageIcon,
  Link2,
  LogOut,
  Merge,
  MessageCircle,
  Pencil,
  Plus,
  Settings,
  Share2,
  Star,
  Trophy,
  Users,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePerfil, useSession } from "@/hooks/use-session";
import { useFeed } from "@/hooks/use-feed";
import { AvisosDeAvaliacao, pendentesDeAvaliacao } from "@/components/goating/aviso-avaliacao";
import { PeladasDaTurma } from "@/components/goating/peladas-da-turma";
import { StoriesDaTurma } from "@/components/goating/stories/stories-da-turma";
import { useChatsNaoLidos } from "@/hooks/use-chat";
import { AbaLiga } from "@/components/goating/liga/aba-liga";
import {
  PERIODOS,
  rotuloDoPeriodo,
  useGoleirosDaTurma,
  useRankingAntesDaUltima,
  useRankingDaTurma,
  type Periodo,
} from "@/hooks/use-turmas";
import { useVoltar } from "@/hooks/use-voltar";
import { BuscaJogador, type PerfilAchado } from "@/components/goating/busca-jogador";
import { AvaliacoesDaTurma, type ResumoDaTurma } from "@/components/goating/avaliacoes-da-turma";
import { ConfigTurma } from "@/components/goating/config-turma";
import { usePedidosDaTurma } from "@/components/goating/pedidos-da-turma";
import { FolhaNome } from "@/components/goating/folha-nome";
import { chaveNome } from "@/lib/placar/lista";
import {
  COLUNA_GRATIS,
  COLUNAS_RANKING,
  NavegadorDoPeriodo,
  PeriodosDoRanking,
  COLUNAS_GOLEIRO,
  TabelaGoleiros,
  ordenarGoleiros,
  type ColunaGoleiro,
  TabelaRanking,
  desempateDoRanking,
  formatarMedia,
  type ColunaRanking,
  type LinhaRanking,
} from "@/components/goating/tabela-ranking";
import { FolhaPremium } from "@/components/goating/cadeado";
import { usePremium } from "@/hooks/use-premium";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { compartilhar } from "@/lib/placar/dados";
import { compartilharRanking } from "@/lib/placar/poster";
import { urlDaFotoDaTurma } from "@/lib/foto-turma";
import {
  compartilharImagemDosGoleiros,
  compartilharTextoDosGoleiros,
} from "@/lib/placar/goleiros-compartilhar";
import { origemDoSite } from "@/lib/site";
import { umaCasa } from "@/lib/formato";
import { tr } from "@/lib/idioma";

type Aba = "ranking" | "liga" | "peladas" | "membros" | "notas";

export const Route = createFileRoute("/turma/$id")({
  ssr: false,
  validateSearch: (
    search: Record<string, unknown>,
  ): { aba?: Aba | undefined; c?: string | undefined; story?: string | undefined } => ({
    aba:
      search["aba"] === "liga"
        ? "liga"
        : search["aba"] === "peladas"
          ? "peladas"
          : search["aba"] === "membros"
            ? "membros"
            : search["aba"] === "notas"
              ? "notas"
              : undefined,
    // código do link de convite: com ele a pessoa entra direto, sem ele vira pedido
    c: typeof search["c"] === "string" ? search["c"] : undefined,
    // destaques pra abrir direto (link da notificação): "mes:2026-10", "ano:2026", "liga:<id>"
    story:
      typeof search["story"] === "string" && /^(mes|ano|liga):[\w-]{1,40}$/.test(search["story"])
        ? search["story"]
        : undefined,
  }),
  head: () => ({ meta: [{ title: tr("Turma · Goating") }] }),
  component: PaginaDaTurma,
});

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "ranking", rotulo: "Ranking" },
  { id: "liga", rotulo: "Liga" },
  { id: "peladas", rotulo: "Peladas" },
  { id: "membros", rotulo: "Jogadores" },
  { id: "notas", rotulo: "Notas" },
];

function PaginaDaTurma() {
  const { id } = useParams({ from: "/turma/$id" });
  const { aba: abaDaUrl, c: codigo, story: storyDaUrl } = useSearch({ from: "/turma/$id" });
  const { userId, carregando } = useSession();
  // o mesmo feed da tela inicial (já em cache): diz quais peladas da turma falta eu avaliar
  const { data: perfil, isLoading: carregandoPerfil } = usePerfil(userId);
  const feed = useFeed(carregandoPerfil ? null : userId, perfil?.cidade ?? null);
  const chats = useChatsNaoLidos(userId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const voltar = useVoltar(() => void navigate({ to: "/turmas" }));
  const aba = abaDaUrl ?? "ranking";
  const { premium } = usePremium();
  const [periodoEscolhido, setPeriodo] = useState<Periodo>("mes");
  const [ordemEscolhida, setOrdem] = useState<ColunaRanking>("vitorias");
  // a tabela do ranking: jogadores (gols, vitórias...) ou goleiros (gols sofridos)
  const [tabelaDe, setTabelaDe] = useState<"jogadores" | "goleiros">("jogadores");
  const [ordemGoleiros, setOrdemGoleiros] = useState<ColunaGoleiro>("media");
  const [bloqueio, setBloqueio] = useState<string | null>(null);
  // sem Premium o ranking fica em vitórias, desde o começo
  const periodo: Periodo = premium ? periodoEscolhido : "tudo";
  // mês/ano passado do ranking (0 = o atual); volta pro atual ao trocar de Mês pra Ano
  const [recuo, setRecuo] = useState(0);
  const recuoAtivo = periodo === "tudo" ? 0 : recuo;
  const ordem: ColunaRanking = premium ? ordemEscolhida : COLUNA_GRATIS;
  const [gerandoImagem, setGerandoImagem] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [renomeando, setRenomeando] = useState<{ memberId: string; nome: string } | null>(null);
  const [nomeNovo, setNomeNovo] = useState("");
  const [nomeConfirmado, setNomeConfirmado] = useState("");
  const [folha, setFolha] = useState<
    | { tipo: "entrar" }
    | { tipo: "sair" }
    | { tipo: "pedir" }
    | { tipo: "excluir" }
    | { tipo: "config" }
    | { tipo: "vincular"; memberId: string; nome: string }
    | { tipo: "juntar"; memberId: string; nome: string; com: { id: string; nome: string } | null }
    | { tipo: "remover"; memberId: string; nome: string; jaJogou: boolean }
    | null
  >(null);

  const turma = useQuery({
    queryKey: ["turma", id],
    enabled: !!userId,
    queryFn: async () => {
      const [turmaRes, membrosRes, peladasRes] = await Promise.all([
        supabase
          .from("crews")
          .select(
            "id, nome, dono_id, escudo_url, capa_url, cidade, moeda, aceita_pedidos, janela_avaliacao_horas",
          )
          .eq("id", id)
          .maybeSingle(),
        supabase
          .from("crew_members")
          .select("id, user_id, nome, admin")
          .eq("crew_id", id)
          .is("removido_em", null)
          .order("nome"),
        supabase
          .from("matches")
          .select("id, titulo, data, horario, status, local, placar_finalizado_em")
          .eq("crew_id", id)
          .order("data", { ascending: false })
          .order("horario", { ascending: false }),
      ]);
      if (turmaRes.error) throw turmaRes.error;
      if (membrosRes.error) throw membrosRes.error;
      if (peladasRes.error) throw peladasRes.error;
      if (!turmaRes.data) return null;

      // quem já jogou sai da turma mas as peladas antigas continuam com ele; o aviso muda
      const ids = membrosRes.data.map((m) => m.id);
      const { data: comJogo } = ids.length
        ? await supabase.from("match_players").select("member_id").in("member_id", ids)
        : { data: [] };
      const jaJogou = new Set((comJogo ?? []).map((l) => l.member_id));

      return {
        ...turmaRes.data,
        membros: membrosRes.data.map((m) => ({ ...m, jaJogou: jaJogou.has(m.id) })),
        peladas: peladasRes.data,
      };
    },
  });

  const ranking = useRankingDaTurma(
    id,
    periodo,
    !!userId && aba === "ranking" && tabelaDe === "jogadores",
    recuoAtivo,
  );
  const goleiros = useGoleirosDaTurma(
    id,
    periodo,
    !!userId && aba === "ranking" && tabelaDe === "goleiros",
    recuoAtivo,
  );
  // setinhas de subiu/caiu só no período atual
  const rankingAntes = useRankingAntesDaUltima(
    id,
    periodo,
    !!userId && aba === "ranking" && recuoAtivo === 0,
  );

  // nota da turma, minha avaliação e a situação do meu pedido de entrada
  const resumo = useQuery({
    queryKey: ["turma-resumo", id, userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("resumo_da_turma", { p_crew_id: id });
      if (error) throw error;
      return (data[0] ?? null) as unknown as
        (ResumoDaTurma & { pedido: string | null; aceita_pedidos: boolean }) | null;
    },
  });
  // o código do link (que entra direto) é só de quem gere a turma: dono e administradores
  const gereATurma =
    !!userId &&
    !!turma.data &&
    (turma.data.dono_id === userId ||
      turma.data.membros.some((m) => m.user_id === userId && m.admin));
  const convite = useQuery({
    queryKey: ["turma-convite", id, userId],
    enabled: gereATurma,
    queryFn: async () => {
      const { data } = await supabase
        .from("crew_invites")
        .select("token")
        .eq("crew_id", id)
        .maybeSingle();
      return data?.token ?? null;
    },
  });
  const pedidos = usePedidosDaTurma(id, !!userId);

  if (carregando || (!!userId && turma.isLoading)) {
    return (
      <div className="app-shell space-y-3 p-4">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }
  if (!userId || !turma.data) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {userId
            ? tr("Essa turma não existe mais.")
            : tr("Entre na sua conta para ver a turma e entrar nela.")}
        </p>
        <Button asChild>
          {userId ? (
            <Link to="/turmas">{tr("Minhas turmas")}</Link>
          ) : (
            <Link to="/auth" search={{ turma: id, ...(codigo ? { c: codigo } : {}) }}>
              {tr("Entrar no Goating")}
            </Link>
          )}
        </Button>
      </div>
    );
  }

  const dados = turma.data;
  const souDono = dados.dono_id === userId;
  const finalizadas = dados.peladas.filter((p) => p.status === "finalizada").length;
  const porJogar = dados.peladas.length - finalizadas;
  const souMembro = dados.membros.some((m) => m.user_id === userId);
  // dono e administradores cuidam da lista de jogadores e das peladas
  const souGestor = souDono || dados.membros.some((m) => m.user_id === userId && m.admin);
  const semConta = dados.membros.filter((m) => !m.user_id);
  const contasNaTurma = dados.membros.flatMap((m) => (m.user_id ? [m.user_id] : []));
  const link = `${origemDoSite()}/turma/${id}${convite.data ? `?c=${convite.data}` : ""}`;
  const pedidosPendentes = souGestor ? (pedidos.data?.length ?? 0) : 0;
  const meuPedido = resumo.data?.pedido ?? null;

  async function recarregar() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["turma", id] }),
      queryClient.invalidateQueries({ queryKey: ["turma-ranking", id] }),
      queryClient.invalidateQueries({ queryKey: ["turma-ranking-anterior", id] }),
      queryClient.invalidateQueries({ queryKey: ["minhas-turmas-resumo"] }),
      queryClient.invalidateQueries({ queryKey: ["turma-resumo", id] }),
      queryClient.invalidateQueries({ queryKey: ["turma-convite", id] }),
      queryClient.invalidateQueries({ queryKey: ["ranking-turmas"] }),
    ]);
  }

  /** Roda uma ação no banco com o botão travado e o aviso certo no final. */
  async function executar(
    acao: () => PromiseLike<{ error: { message: string } | null }>,
    sucesso: string,
    falha: string,
  ) {
    setOcupado(true);
    const { error } = await acao();
    setOcupado(false);
    if (error) {
      // mensagens das funções do banco já vêm em português e explicam o motivo
      toast.error(/[áéíóúãõç]/i.test(error.message) ? tr(error.message) : falha);
      return false;
    }
    toast.success(sucesso);
    setFolha(null);
    await recarregar();
    return true;
  }

  const entrar = (memberId?: string) =>
    executar(
      () =>
        supabase.rpc("entrar_na_turma", {
          p_crew_id: id,
          ...(memberId ? { p_member_id: memberId } : {}),
          ...(codigo ? { p_token: codigo } : {}),
        }),
      tr("Você entrou na turma!"),
      tr("Não deu pra entrar na turma."),
    );

  const pedirEntrada = () =>
    executar(
      () => supabase.rpc("pedir_entrada_na_turma", { p_crew_id: id }),
      tr("Pedido enviado. O organizador vai responder."),
      tr("Não deu pra enviar o pedido."),
    );

  const cancelarPedido = () =>
    executar(
      () => supabase.rpc("cancelar_pedido_de_entrada", { p_crew_id: id }),
      tr("Pedido cancelado."),
      tr("Não deu pra cancelar o pedido."),
    );

  const sair = () =>
    executar(
      () => supabase.rpc("sair_da_turma", { p_crew_id: id }),
      tr("Você saiu da turma."),
      tr("Não deu pra sair da turma."),
    );

  async function excluirTurma() {
    setOcupado(true);
    const { error } = await supabase.rpc("excluir_turma", { p_crew_id: id });
    setOcupado(false);
    if (error) {
      toast.error(
        /[áéíóúãõç]/i.test(error.message) ? tr(error.message) : tr("Não deu pra excluir a turma."),
      );
      return;
    }
    toast.success(tr("Turma excluída."));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["minhas-turmas-resumo"] }),
      queryClient.invalidateQueries({ queryKey: ["minhas-turmas"] }),
      queryClient.invalidateQueries({ queryKey: ["feed"] }),
    ]);
    await navigate({ to: "/turmas", replace: true });
  }

  const adicionarConta = (perfil: PerfilAchado) =>
    executar(
      () =>
        supabase
          .from("crew_members")
          .insert({ crew_id: id, user_id: perfil.id, nome: perfil.nome_exibicao }),
      tr("{{nome_exibicao}} entrou na turma.", { nome_exibicao: perfil.nome_exibicao }),
      tr("Não deu pra adicionar esse jogador."),
    );

  async function adicionarNome() {
    const nome = nomeNovo.trim();
    if (!nome) return;
    const repetido = dados.membros.find((m) => chaveNome(m.nome) === chaveNome(nome));
    if (repetido) {
      toast.error(
        tr("Já existe {{nome}} na turma. Diferencie o nome (sobrenome, apelido).", {
          nome: repetido.nome,
        }),
      );
      return;
    }
    const ok = await executar(
      () => supabase.from("crew_members").insert({ crew_id: id, nome }),
      tr("{{nome}} entrou na turma.", { nome }),
      tr("Não deu pra adicionar esse jogador."),
    );
    if (ok) setNomeNovo("");
  }

  const vincular = (memberId: string, perfil: PerfilAchado) =>
    executar(
      () => supabase.rpc("vincular_membro", { p_member_id: memberId, p_user_id: perfil.id }),
      tr("Histórico ligado à conta de {{nome_exibicao}}.", { nome_exibicao: perfil.nome_exibicao }),
      tr("Não deu pra vincular."),
    );

  const juntar = (origem: { id: string; nome: string }, destino: { id: string; nome: string }) =>
    executar(
      () => supabase.rpc("juntar_membros", { p_origem: origem.id, p_destino: destino.id }),
      tr("Histórico de {{nome}} passou pra {{nome2}}.", { nome: origem.nome, nome2: destino.nome }),
      tr("Não deu pra juntar os dois."),
    );

  const renomear = (memberId: string, nome: string) =>
    executar(
      () => supabase.from("crew_members").update({ nome }).eq("id", memberId),
      tr("Nome corrigido."),
      tr("Não deu pra mudar o nome."),
    );

  const remover = (memberId: string, nome: string) =>
    executar(
      () => supabase.rpc("remover_da_turma", { p_member_id: memberId }),
      tr("{{nome}} saiu da turma.", { nome }),
      tr("Não deu pra tirar esse jogador."),
    );

  const definirAdmin = (memberId: string, nome: string, admin: boolean) =>
    executar(
      () => supabase.rpc("definir_admin", { p_member_id: memberId, p_admin: admin }),
      admin
        ? tr("{{nome}} agora é administrador da turma.", { nome })
        : tr("{{nome}} não é mais administrador.", { nome }),
      tr("Não deu pra mudar o administrador."),
    );

  async function convidar() {
    const resultado = await compartilhar(
      tr('Entra na turma "{{nome}}" no Goating:\n{{link}}', { nome: dados.nome, link }),
    );
    if (resultado === "copiado") toast.success(tr("Link copiado. Manda no grupo!"));
  }

  const ordenar = <T extends LinhaRanking>(lista: T[]) =>
    [...lista].sort(
      (a, b) =>
        b[ordem] - a[ordem] ||
        // desempate: vitórias, MVPs, menos jogos
        desempateDoRanking(a, b),
    );
  const linhas = ordenar(ranking.data ?? []);
  // posições antes da última pelada, na mesma ordem: viram as setinhas de subiu/caiu
  const posicoesAntes =
    recuoAtivo === 0 && rankingAntes.data
      ? new Map(ordenar(rankingAntes.data).map((l, i) => [l.member_id, i + 1]))
      : null;
  const rotuloPeriodo = rotuloDoPeriodo(periodo, recuoAtivo);
  // até onde dá pra voltar: o mês/ano da pelada mais antiga da turma
  const maisAntiga = turma.data?.peladas.at(-1)?.data;
  const maximoRecuo = (() => {
    if (!maisAntiga || periodo === "tudo") return 0;
    const [a, m] = maisAntiga.split("-").map(Number);
    const hoje = new Date();
    return periodo === "ano"
      ? Math.max(0, hoje.getFullYear() - a!)
      : Math.max(0, (hoje.getFullYear() - a!) * 12 + hoje.getMonth() + 1 - m!);
  })();
  const colunaOrdenada = COLUNAS_RANKING.find((c) => c.id === ordem);

  const linhasGoleiros = ordenarGoleiros(goleiros.data ?? [], ordemGoleiros);
  const colunaGoleiro = COLUNAS_GOLEIRO.find((c) => c.id === ordemGoleiros);

  async function compartilharTextoGoleiros() {
    const resultado = await compartilharTextoDosGoleiros(
      dados.nome,
      tr("Goleiros de {{rotuloPeriodo}}, por {{nome}}", {
        rotuloPeriodo,
        nome: tr(colunaGoleiro?.nome ?? "média"),
      }),
      linhasGoleiros,
    );
    if (resultado === "copiado") toast.success(tr("Goleiros copiados. Cola no grupo!"));
  }

  async function compartilharTabelaGoleiros() {
    setGerandoImagem(true);
    try {
      const resultado = await compartilharImagemDosGoleiros({
        etiqueta: tr("GOLEIROS DA TURMA"),
        titulo: dados.nome,
        periodo: rotuloPeriodo,
        ordem: ordemGoleiros,
        linhas: linhasGoleiros,
      });
      if (resultado === "baixado") toast.success(tr("Tabela baixada. Manda no grupo!"));
    } catch {
      toast.error(tr("Não deu pra gerar a tabela."));
    } finally {
      setGerandoImagem(false);
    }
  }

  /** Texto pro WhatsApp: um jogador por bloco, com todos os números. */
  async function compartilharTexto() {
    const medalhas = ["🥇", "🥈", "🥉"];
    const texto = [
      `🏆 *${dados.nome}*`,
      tr("Ranking de {{rotuloPeriodo}}, por {{nome}}", {
        rotuloPeriodo,
        nome: tr(colunaOrdenada?.nome ?? "gols"),
      }),
      "",
      ...linhas.slice(0, 15).flatMap((l, i) => [
        `${medalhas[i] ?? `${i + 1}.`} *${l.nome}*`,
        tr(
          "   {{jogos}} {{jogo}} · {{vitorias}} {{vitoria}} · {{gols}} {{gol}}{{valor}} · {{media}} por jogo · {{aproveitamento}}%",
          {
            jogos: l.jogos,
            jogo: l.jogos === 1 ? tr("jogo") : tr("jogos"),
            vitorias: l.vitorias,
            vitoria: l.vitorias === 1 ? tr("vitória") : tr("vitórias"),
            gols: l.gols,
            gol: l.gols === 1 ? tr("gol") : tr("gols"),
            valor: l.mvps ? ` · ${l.mvps} ${l.mvps === 1 ? "MVP" : "MVPs"}` : "",
            media: formatarMedia(l.media),
            aproveitamento: l.aproveitamento,
          },
        ),
        // os outros lances só aparecem pra quem tem algum
        ...(l.assistencias + l.defesas + l.amarelos + l.azuis + l.vermelhos > 0
          ? [
              `   ${[
                l.assistencias
                  ? tr("{{assistencias}} assist.", { assistencias: l.assistencias })
                  : "",
                l.defesas
                  ? `${l.defesas} ${l.defesas === 1 ? tr("defesa épica") : tr("defesas épicas")}`
                  : "",
                l.amarelos ? `🟨 ${l.amarelos}` : "",
                l.azuis ? `🟦 ${l.azuis}` : "",
                l.vermelhos ? `🟥 ${l.vermelhos}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}`,
            ]
          : []),
      ]),
    ].join("\n");
    const resultado = await compartilhar(texto);
    if (resultado === "copiado") toast.success(tr("Ranking copiado. Cola no grupo!"));
  }

  async function compartilharTabela() {
    setGerandoImagem(true);
    try {
      const resultado = await compartilharRanking(
        {
          turma: dados.nome,
          periodo: rotuloPeriodo,
          // colunas do pôster, na ordem da tabela: a ordenada fica em destaque
          colunaOrdenada: COLUNAS_RANKING.findIndex((c) => c.id === ordem),
          linhas: linhas.map((l) => ({
            nome: l.nome,
            jogos: l.jogos,
            vitorias: l.vitorias,
            gols: l.gols,
            assistencias: l.assistencias,
            mvps: l.mvps,
            media: formatarMedia(l.media),
            aproveitamento: l.aproveitamento,
          })),
        },
        "goating-ranking.png",
      );
      if (resultado === "baixado") toast.success(tr("Tabela baixada. Manda no grupo!"));
    } catch {
      toast.error(tr("Não deu pra gerar a tabela."));
    } finally {
      setGerandoImagem(false);
    }
  }

  const escudo = urlDaFotoDaTurma(dados.escudo_url);
  const capa = urlDaFotoDaTurma(dados.capa_url);

  const passadas = dados.peladas.filter((p) => p.status === "finalizada");
  const faltaAvaliar = pendentesDeAvaliacao(
    (feed.data?.finalizadas ?? []).filter((p) => p.crew_id === id),
  );

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="relative isolate overflow-hidden bg-primary px-4 pt-4 pb-5">
        {/* capa no fundo, escurecida pra o texto continuar legível por cima de qualquer foto */}
        {capa && (
          <>
            <img src={capa} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/55 via-black/25 to-black/80" />
          </>
        )}
        <div className="flex items-center gap-2">
          <button type="button" aria-label={tr("Voltar")} onClick={voltar}>
            <ArrowLeft className="size-5 text-primary-foreground" />
          </button>
          <span
            className={cn(
              "ml-1 flex-1 text-xs font-semibold tracking-wide uppercase",
              capa ? "text-white/80" : "text-mint",
            )}
          >
            {tr("Turma")}
          </span>
          {souGestor && (
            <button
              type="button"
              onClick={convidar}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold",
                capa ? "bg-black/45 text-white" : "bg-mint/15 text-mint",
              )}
            >
              <Link2 className="size-4" /> {tr("Convidar")}
            </button>
          )}
          {souGestor && (
            <button
              type="button"
              aria-label={tr("Configurações da turma")}
              onClick={() => setFolha({ tipo: "config" })}
              className={cn(
                "relative flex size-8 items-center justify-center rounded-full",
                capa ? "bg-black/45 text-white" : "bg-mint/15 text-mint",
              )}
            >
              <Settings className="size-4" />
              {pedidosPendentes > 0 && (
                <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">
                  {pedidosPendentes}
                </span>
              )}
            </button>
          )}
        </div>
        <div className={cn("flex items-end gap-3", capa ? "mt-20" : "mt-4")}>
          <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/85 bg-primary shadow-lg">
            {escudo ? (
              <img src={escudo} alt="" className="size-full object-cover" />
            ) : (
              <Users className="size-7 text-mint" />
            )}
          </span>
          <div className="min-w-0 pb-0.5">
            <h1 className="truncate text-2xl leading-tight font-extrabold text-primary-foreground">
              {dados.nome}
            </h1>
            <p className={cn("mt-0.5 text-sm", capa ? "text-white/85" : "text-mint")}>
              {dados.membros.length} {dados.membros.length === 1 ? tr("jogador") : tr("jogadores")}{" "}
              · {passadas.length} {passadas.length === 1 ? tr("pelada") : tr("peladas")}
              {resumo.data?.nota != null && (
                <>
                  {" · "}
                  <Star className="mb-0.5 inline size-3.5 fill-current" />{" "}
                  {umaCasa(Number(resumo.data.nota))}
                </>
              )}
            </p>
          </div>
        </div>
      </header>

      <div className="space-y-3 p-4">
        <StoriesDaTurma
          crewId={id}
          turma={dados.nome}
          escudo={escudo}
          userId={userId}
          abrir={storyDaUrl}
        />
        <AvisosDeAvaliacao peladas={faltaAvaliar} />
        {(souMembro || souDono) && (
          <Button asChild className="w-full justify-between" variant="outline">
            <Link to="/turma/$id/chat" params={{ id }}>
              <span className="flex items-center gap-2 font-bold">
                <MessageCircle className="size-4 text-primary" /> {tr("Chat da turma")}
              </span>
              {chats.naoLidas(id) > 0 ? (
                <span className="rounded-full bg-mint px-2 py-0.5 text-xs font-extrabold text-mint-foreground">
                  {chats.naoLidas(id)} {chats.naoLidas(id) === 1 ? tr("nova") : tr("novas")}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">{tr("Abrir")}</span>
              )}
            </Link>
          </Button>
        )}
        {/* com o código do link do organizador entra direto; sem ele, pede e espera aprovação */}
        {!souMembro && !souDono && codigo && (
          <Button
            className="w-full"
            disabled={ocupado}
            onClick={() => (semConta.length > 0 ? setFolha({ tipo: "entrar" }) : void entrar())}
          >
            <UserPlus className="mr-2 size-4" /> {tr("Entrar na turma")}
          </Button>
        )}
        {!souMembro && !souDono && !codigo && resumo.data && (
          <>
            {meuPedido === "pendente" ? (
              <div className="flex items-center gap-3 rounded-2xl bg-mint-soft p-3">
                <p className="flex-1 text-sm font-semibold text-primary">
                  {tr("Pedido enviado. Esperando o organizador responder.")}
                </p>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => void cancelarPedido()}
                  className="shrink-0 text-xs font-semibold text-muted-foreground underline"
                >
                  {tr("Cancelar")}
                </button>
              </div>
            ) : resumo.data.aceita_pedidos ? (
              <Button
                className="w-full"
                disabled={ocupado}
                onClick={() => setFolha({ tipo: "pedir" })}
              >
                <UserPlus className="mr-2 size-4" /> {tr("Pedir pra entrar")}
              </Button>
            ) : (
              <p className="rounded-2xl bg-card p-3 text-center text-xs text-muted-foreground shadow-[var(--shadow-card)]">
                {tr(
                  "Essa turma não está aceitando pedidos. Pra entrar, só com o link de quem organiza.",
                )}
              </p>
            )}
          </>
        )}

        <Abas
          opcoes={ABAS}
          valor={aba}
          onMudar={(nova) =>
            void navigate({
              to: "/turma/$id",
              params: { id },
              search: {
                ...(nova === "ranking" ? {} : { aba: nova }),
                ...(codigo ? { c: codigo } : {}),
              },
              replace: true,
            })
          }
        />

        {aba === "ranking" && (
          <>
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
                rotulo={rotuloPeriodo}
                voltar={recuoAtivo}
                onMudar={setRecuo}
                maximo={maximoRecuo}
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
              ) : linhasGoleiros.length === 0 ? (
                <Vazio>
                  {tr(
                    "Nenhum goleiro marcado nesse período. No placar, o jogador com posição GOL de cada time já entra como goleiro.",
                  )}
                </Vazio>
              ) : (
                <TabelaGoleiros
                  linhas={linhasGoleiros}
                  userId={userId}
                  ordem={ordemGoleiros}
                  onOrdenar={setOrdemGoleiros}
                />
              )
            ) : ranking.isLoading ? (
              <Skeleton className="h-64 w-full rounded-2xl" />
            ) : linhas.length === 0 ? (
              <Vazio>{tr("Nenhuma pelada com placar nesse período ainda.")}</Vazio>
            ) : (
              <TabelaRanking
                linhas={linhas}
                ordem={ordem}
                onOrdenar={setOrdem}
                userId={userId}
                premium={premium}
                onBloqueado={() => setBloqueio(tr("Ordenar o ranking"))}
                posicoesAntes={posicoesAntes}
              />
            )}
            {bloqueio && <FolhaPremium recurso={bloqueio} onFechar={() => setBloqueio(null)} />}
          </>
        )}

        {aba === "liga" && <AbaLiga crewId={id} souGestor={souGestor} userId={userId} />}

        {aba === "notas" &&
          (resumo.data ? (
            <AvaliacoesDaTurma crewId={id} resumo={resumo.data} onMudou={recarregar} />
          ) : (
            <Skeleton className="h-40 w-full rounded-2xl" />
          ))}

        {aba === "peladas" && (
          <>
            {souGestor && (
              <Button asChild className="w-full">
                <Link to="/criar" search={{ turma: id }}>
                  <Plus className="mr-2 size-4" /> {tr("Criar pelada dessa turma")}
                </Link>
              </Button>
            )}
            {dados.peladas.length === 0 ? (
              <Vazio>{tr("Essa turma ainda não tem pelada.")}</Vazio>
            ) : (
              <PeladasDaTurma
                peladas={dados.peladas.filter((p) => p.status !== "cancelada")}
                faltaAvaliar={new Set(faltaAvaliar.map((p) => p.id))}
              />
            )}
          </>
        )}

        {aba === "membros" && (
          <>
            {souGestor && (
              <section className="space-y-3 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
                <h2 className="text-sm font-bold text-foreground">{tr("Chamar a galera")}</h2>
                <Button variant="outline" className="w-full" onClick={convidar}>
                  <Link2 className="mr-2 size-4" /> {tr("Mandar link da turma")}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {tr(
                    "Quem abrir o link entra sozinho. Se já jogou como nome solto, escolhe o próprio nome e leva o histórico.",
                  )}
                </p>
                <BuscaJogador
                  ignorar={contasNaTurma}
                  ocupado={ocupado}
                  onEscolher={adicionarConta}
                />
                <div className="flex gap-2">
                  <Input
                    value={nomeNovo}
                    onChange={(e) => setNomeNovo(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void adicionarNome();
                    }}
                    placeholder={tr("Ou só o nome, pra quem não tem conta")}
                  />
                  <Button disabled={ocupado || !nomeNovo.trim()} onClick={adicionarNome}>
                    {tr("Adicionar")}
                  </Button>
                </div>
              </section>
            )}

            {dados.membros.length === 0 ? (
              <Vazio>{tr("Ninguém na turma ainda.")}</Vazio>
            ) : (
              <div className="divide-y divide-border rounded-2xl bg-card shadow-[var(--shadow-card)]">
                {dados.membros.map((m) => (
                  <div key={m.id} className="flex items-center gap-2 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-foreground">
                        {m.nome}
                        {m.user_id === userId && (
                          <span className="text-muted-foreground"> {tr("(você)")}</span>
                        )}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {m.user_id === dados.dono_id
                          ? tr("Dono da turma")
                          : m.admin
                            ? tr("Administrador")
                            : m.user_id
                              ? tr("Com conta")
                              : tr("Sem conta")}
                      </span>
                    </span>
                    {souGestor && (
                      <button
                        type="button"
                        aria-label={tr("Corrigir o nome de {{nome}}", { nome: m.nome })}
                        onClick={() => setRenomeando({ memberId: m.id, nome: m.nome })}
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    )}
                    {m.user_id && m.user_id !== userId && (
                      <Link
                        to="/jogador/$id"
                        params={{ id: m.user_id }}
                        className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                      >
                        {tr("Perfil")}
                      </Link>
                    )}
                    {souDono && m.user_id && m.user_id !== dados.dono_id && (
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => definirAdmin(m.id, m.nome, !m.admin)}
                        className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                      >
                        {m.admin ? tr("Tirar admin") : tr("Tornar admin")}
                      </button>
                    )}
                    {souGestor && !m.user_id && (
                      <button
                        type="button"
                        onClick={() => setFolha({ tipo: "vincular", memberId: m.id, nome: m.nome })}
                        className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                      >
                        {tr("Vincular conta")}
                      </button>
                    )}
                    {souGestor && !m.user_id && dados.membros.length > 1 && (
                      <button
                        type="button"
                        aria-label={tr("Juntar {{nome}} com outro jogador", { nome: m.nome })}
                        title={tr("Juntar com outro jogador")}
                        onClick={() =>
                          setFolha({ tipo: "juntar", memberId: m.id, nome: m.nome, com: null })
                        }
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
                      >
                        <Merge className="size-4" />
                      </button>
                    )}
                    {souGestor &&
                      m.user_id !== userId &&
                      m.user_id !== dados.dono_id &&
                      (souDono || !m.admin) && (
                        <button
                          type="button"
                          aria-label={tr("Tirar {{nome}} da turma", { nome: m.nome })}
                          disabled={ocupado}
                          onClick={() =>
                            setFolha({
                              tipo: "remover",
                              memberId: m.id,
                              nome: m.nome,
                              jaJogou: m.jaJogou,
                            })
                          }
                          className="flex size-8 items-center justify-center rounded-lg text-muted-foreground"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                  </div>
                ))}
              </div>
            )}

            {souMembro && !souDono && (
              <Button
                variant="ghost"
                className="w-full text-muted-foreground"
                onClick={() => setFolha({ tipo: "sair" })}
              >
                <LogOut className="mr-2 size-4" /> {tr("Sair da turma")}
              </Button>
            )}
          </>
        )}
      </div>

      {aba === "ranking" &&
        (tabelaDe === "goleiros" ? linhasGoleiros.length > 0 : linhas.length > 0) && (
          <div className="sticky bottom-0 mt-auto border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]">
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={tabelaDe === "goleiros" ? compartilharTextoGoleiros : compartilharTexto}
              >
                <Share2 className="mr-2 size-4" /> {tr("Texto")}
              </Button>
              <Button
                variant={souMembro || souDono ? "default" : "outline"}
                className="flex-[2]"
                disabled={gerandoImagem}
                onClick={tabelaDe === "goleiros" ? compartilharTabelaGoleiros : compartilharTabela}
              >
                <ImageIcon className="mr-2 size-4" />{" "}
                {gerandoImagem ? tr("Gerando…") : tr("Compartilhar tabela")}
              </Button>
            </div>
          </div>
        )}

      {renomeando && (
        <FolhaNome
          nomeAtual={renomeando.nome}
          nomesEmUso={dados.membros.filter((m) => m.id !== renomeando.memberId).map((m) => m.nome)}
          onSalvar={(nome) => renomear(renomeando.memberId, nome)}
          onFechar={() => setRenomeando(null)}
        />
      )}

      {folha?.tipo === "entrar" && (
        <Folha titulo={tr("Você já jogou nessa turma?")} onFechar={() => setFolha(null)}>
          <p className="text-sm text-muted-foreground">
            {tr("Se um desses nomes é você, toque nele: gols e vitórias passam pra sua conta.")}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {semConta.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={ocupado}
                onClick={() => entrar(m.id)}
                className="rounded-xl border border-border bg-background px-3 py-2.5 text-left text-sm font-semibold"
              >
                {m.nome}
              </button>
            ))}
          </div>
          <Button className="w-full" disabled={ocupado} onClick={() => entrar()}>
            {tr("Não, sou novo aqui")}
          </Button>
        </Folha>
      )}

      {folha?.tipo === "vincular" && (
        <Folha
          titulo={tr("De quem é a conta de {{nome}}?", { nome: folha.nome })}
          onFechar={() => setFolha(null)}
        >
          <p className="text-sm text-muted-foreground">
            {tr("O histórico de {{nome}} nessa turma passa pra conta escolhida.", {
              nome: folha.nome,
            })}
          </p>
          <BuscaJogador
            ignorar={[]}
            rotuloAcao={tr("É essa")}
            ocupado={ocupado}
            onEscolher={(perfil) => vincular(folha.memberId, perfil)}
          />
        </Folha>
      )}

      {folha?.tipo === "juntar" &&
        (folha.com ? (
          <Folha
            titulo={tr("Juntar {{nome}} com {{nome2}}?", {
              nome: folha.nome,
              nome2: folha.com.nome,
            })}
            onFechar={() => setFolha(null)}
          >
            <p className="text-sm text-muted-foreground">
              {tr("As peladas, os gols e as vitórias de")} <strong>{folha.nome}</strong>{" "}
              {tr("passam pra")} <strong>{folha.com.nome}</strong>
              {tr(
                ", e o cadastro de {{nome}} some da turma. Use só quando os dois são a mesma pessoa. Não dá pra desfazer.",
                { nome: folha.nome },
              )}
            </p>
            <Button
              className="w-full"
              disabled={ocupado}
              onClick={() => {
                if (folha.com) void juntar({ id: folha.memberId, nome: folha.nome }, folha.com);
              }}
            >
              {tr("Juntar os dois")}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setFolha({ ...folha, com: null })}
            >
              {tr("Escolher outro")}
            </Button>
          </Folha>
        ) : (
          <Folha
            titulo={tr("{{nome}} é a mesma pessoa que...", { nome: folha.nome })}
            onFechar={() => setFolha(null)}
          >
            <p className="text-sm text-muted-foreground">
              {tr("Pra cadastro duplicado: toque em quem fica com o histórico de {{nome}}.", {
                nome: folha.nome,
              })}
            </p>
            <div className="max-h-[50dvh] divide-y divide-border overflow-auto rounded-2xl border border-border">
              {dados.membros
                .filter((m) => m.id !== folha.memberId)
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFolha({ ...folha, com: { id: m.id, nome: m.nome } })}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left active:bg-secondary/60"
                  >
                    <span className="truncate text-sm font-semibold text-foreground">{m.nome}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {m.user_id ? tr("Com conta") : tr("Sem conta")}
                    </span>
                  </button>
                ))}
            </div>
          </Folha>
        ))}

      {folha?.tipo === "remover" && (
        <Folha
          titulo={tr("Tirar {{nome}} da turma?", { nome: folha.nome })}
          onFechar={() => setFolha(null)}
        >
          <p className="text-sm text-muted-foreground">
            {folha.jaJogou
              ? tr(
                  "Sai da lista de jogadores e do ranking. As peladas que já aconteceram continuam como foram. Se o nome voltar numa lista, o jogador volta pra turma com os gols e vitórias que tinha.",
                )
              : tr(
                  "Esse jogador ainda não jogou nenhuma pelada da turma: sai sem deixar nada pra trás.",
                )}
          </p>
          <Button
            variant="destructive"
            className="w-full"
            disabled={ocupado}
            onClick={() => remover(folha.memberId, folha.nome)}
          >
            {tr("Tirar da turma")}
          </Button>
          <Button variant="outline" className="w-full" onClick={() => setFolha(null)}>
            {tr("Cancelar")}
          </Button>
        </Folha>
      )}

      {folha?.tipo === "pedir" && (
        <Folha titulo={tr("Pedir pra entrar na turma?")} onFechar={() => setFolha(null)}>
          <p className="text-sm text-muted-foreground">
            {tr(
              "O dono ou um administrador da turma recebe o seu pedido e vê o seu perfil: carta, estatísticas e os comentários de quem já jogou com você. Se aprovarem, a turma aparece na sua lista.",
            )}
          </p>
          <Button className="w-full" disabled={ocupado} onClick={() => void pedirEntrada()}>
            {tr("Enviar pedido")}
          </Button>
          <Button variant="outline" className="w-full" onClick={() => setFolha(null)}>
            {tr("Cancelar")}
          </Button>
        </Folha>
      )}

      {folha?.tipo === "config" && (
        <ConfigTurma
          turma={dados}
          souDono={souDono}
          onMudou={recarregar}
          onExcluir={() => {
            setNomeConfirmado("");
            setFolha({ tipo: "excluir" });
          }}
          onFechar={() => setFolha(null)}
        />
      )}

      {folha?.tipo === "excluir" && (
        <Folha titulo={tr("Excluir a turma?")} onFechar={() => setFolha(null)}>
          <p className="text-sm text-muted-foreground">
            {tr(
              "A turma some do app, com o ranking e a lista de jogadores, e não dá pra desfazer.",
            )}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              {finalizadas === 0
                ? tr("Nenhuma pelada já jogada pra guardar.")
                : tr(
                    "{{finalizadas}} {{pelada}} no histórico de quem jogou, com placar, gols, avaliações e XP.",
                    {
                      finalizadas,
                      pelada:
                        finalizadas === 1
                          ? tr("pelada já jogada continua")
                          : tr("peladas já jogadas continuam"),
                    },
                  )}
            </li>
            <li>
              {porJogar === 0
                ? tr("Nenhuma pelada agendada pra apagar.")
                : `${porJogar} ${porJogar === 1 ? tr("pelada que ainda não aconteceu é apagada") : tr("peladas que ainda não aconteceram são apagadas")}.`}
            </li>
          </ul>
          <p className="text-sm text-foreground">
            {tr("Pra confirmar, escreva o nome da turma:")}{" "}
            <span className="font-bold">{dados.nome}</span>
          </p>
          <Input
            value={nomeConfirmado}
            onChange={(e) => setNomeConfirmado(e.target.value)}
            aria-label={tr("Nome da turma")}
            autoCapitalize="none"
            autoCorrect="off"
          />
          <Button
            variant="destructive"
            className="w-full"
            disabled={
              ocupado || nomeConfirmado.trim().toLowerCase() !== dados.nome.trim().toLowerCase()
            }
            onClick={excluirTurma}
          >
            {tr("Excluir turma")}
          </Button>
          <Button variant="outline" className="w-full" onClick={() => setFolha(null)}>
            {tr("Cancelar")}
          </Button>
        </Folha>
      )}

      {folha?.tipo === "sair" && (
        <Folha titulo={tr("Sair da turma?")} onFechar={() => setFolha(null)}>
          <p className="text-sm text-muted-foreground">
            {tr(
              "A turma some da sua lista. Seus gols e vitórias continuam no ranking dela, só com o nome.",
            )}
          </p>
          <Button variant="destructive" className="w-full" disabled={ocupado} onClick={sair}>
            {tr("Sair da turma")}
          </Button>
          <Button variant="outline" className="w-full" onClick={() => setFolha(null)}>
            {tr("Ficar")}
          </Button>
        </Folha>
      )}
    </div>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl bg-card p-6 text-center text-sm text-muted-foreground shadow-[var(--shadow-card)]">
      {children}
    </p>
  );
}

function Folha({
  titulo,
  onFechar,
  children,
}: {
  titulo: string;
  onFechar: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={titulo}
        className="max-h-[85dvh] w-full max-w-[480px] space-y-3 overflow-auto rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <h2 className="text-lg font-extrabold text-foreground">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

function Abas<T extends string>({
  opcoes,
  valor,
  onMudar,
}: {
  opcoes: { id: T; rotulo: string }[];
  valor: T;
  onMudar: (valor: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-xl bg-secondary p-1">
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={valor === o.id}
          onClick={() => onMudar(o.id)}
          className={cn(
            "flex-1 rounded-lg py-1.5 text-xs font-bold transition-colors",
            valor === o.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
          )}
        >
          {tr(o.rotulo)}
        </button>
      ))}
    </div>
  );
}
