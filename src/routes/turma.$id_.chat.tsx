import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  Ban,
  CircleSlash,
  Flag,
  ClipboardList,
  Clock,
  Copy,
  MoreHorizontal,
  Plus,
  SendHorizontal,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { useVoltar } from "@/hooks/use-voltar";
import { useAvatarUrl } from "@/hooks/use-avatar";
import { marcarChatLido, useChat, useChatsNaoLidos, type Mensagem } from "@/hooks/use-chat";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CartaoLista } from "@/components/goating/chat/cartao-lista";
import { ListaFixa } from "@/components/goating/chat/lista-fixa";
import { CartaoCobranca } from "@/components/goating/chat/cartao-cobranca";
import { CartaoLiga } from "@/components/goating/chat/cartao-liga";
import { FolhaCobranca } from "@/components/goating/chat/folha-cobranca";
import { quandoDaPelada } from "@/lib/quando-da-pelada";
import { urlDaFotoDaTurma } from "@/lib/foto-turma";
import { abrirForaDoApp, noApp } from "@/lib/nativo";
import { cn } from "@/lib/utils";
import { localeAtual } from "@/lib/formato";
import { tr, trErro } from "@/lib/idioma";

export const Route = createFileRoute("/turma/$id_/chat")({
  ssr: false,
  head: () => ({ meta: [{ title: tr("Chat da turma · Goating") }] }),
  component: ChatDaTurma,
});

type Pessoa = { nome: string; foto: string | null };

/** Mensagens da mesma pessoa com menos de 5 min entre elas ficam juntas, sem repetir o nome. */
const JUNTAR_MS = 5 * 60_000;

const mesmoDia = (a: string, b: string) =>
  new Date(a).toDateString() === new Date(b).toDateString();

function rotuloDoDia(iso: string) {
  const data = new Date(iso);
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  if (data.toDateString() === hoje.toDateString()) return tr("Hoje");
  if (data.toDateString() === ontem.toDateString()) return tr("Ontem");
  return data.toLocaleDateString(localeAtual(), {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    ...(data.getFullYear() !== hoje.getFullYear() ? { year: "numeric" } : {}),
  });
}

/** lista ou cobrança que o organizador encerrou */
const encerrada = (m: Mensagem) => !!(m.dados as { encerrada_em?: string } | null)?.encerrada_em;

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString(localeAtual(), { hour: "2-digit", minute: "2-digit" });

/** Texto com os links (http/https) clicáveis; o resto continua texto puro. */
function comLinks(texto: string, meu: boolean): ReactNode[] {
  return texto.split(/(https?:\/\/[^\s<]+)/g).map((parte, i) =>
    /^https?:\/\//.test(parte) ? (
      <a
        key={i}
        href={parte}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if (!noApp()) return;
          e.preventDefault();
          void abrirForaDoApp(parte);
        }}
        className={cn("break-all underline", meu ? "text-mint" : "text-primary")}
      >
        {parte}
      </a>
    ) : (
      parte
    ),
  );
}

function ChatDaTurma() {
  const { id } = useParams({ from: "/turma/$id_/chat" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userId, carregando: carregandoSessao } = useSession();
  const voltar = useVoltar(() => void navigate({ to: "/turma/$id", params: { id } }));

  useEffect(() => {
    if (!carregandoSessao && !userId) void navigate({ to: "/auth", replace: true });
  }, [carregandoSessao, userId, navigate]);

  const turma = useQuery({
    queryKey: ["chat-turma", id, userId],
    enabled: !!userId,
    queryFn: async () => {
      const [crewRes, membrosRes, membroRes] = await Promise.all([
        supabase.from("crews").select("nome, escudo_url, dono_id").eq("id", id).maybeSingle(),
        supabase
          .from("crew_members")
          .select("user_id, admin")
          .eq("crew_id", id)
          .is("removido_em", null)
          .not("user_id", "is", null),
        supabase.rpc("membro_da_turma", { p_crew_id: id }),
      ]);
      if (crewRes.error) throw crewRes.error;
      const membros = membrosRes.data ?? [];
      const ids = [
        ...new Set([...membros.map((m) => m.user_id!), crewRes.data?.dono_id].filter(Boolean)),
      ] as string[];
      return {
        crew: crewRes.data,
        souMembro: membroRes.data === true,
        souGestor:
          crewRes.data?.dono_id === userId || membros.some((m) => m.user_id === userId && m.admin),
        participantes: ids,
      };
    },
  });
  const souMembro = !!turma.data?.souMembro;

  const chat = useChat(id, userId, souMembro);

  // quem eu bloqueei: as mensagens dessas pessoas ficam escondidas pra mim
  const bloqueios = useQuery({
    queryKey: ["bloqueios", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("bloqueios").select("bloqueado_id");
      if (error) throw error;
      return new Set(data.map((b) => b.bloqueado_id));
    },
  });
  const bloqueados = bloqueios.data ?? new Set<string>();
  const [denunciando, setDenunciando] = useState<Mensagem | null>(null);

  async function bloquear(pessoa: string, bloquear: boolean) {
    const { error } = bloquear
      ? await supabase.from("bloqueios").insert({ user_id: userId!, bloqueado_id: pessoa })
      : await supabase.from("bloqueios").delete().eq("bloqueado_id", pessoa);
    if (error) return void toast.error(tr("Não deu pra fazer isso agora."));
    await queryClient.invalidateQueries({ queryKey: ["bloqueios", userId] });
    await queryClient.invalidateQueries({ queryKey: ["chats-nao-lidos"] });
    toast.success(
      bloquear
        ? tr("Pessoa bloqueada. As mensagens dela não aparecem mais pra você.")
        : tr("Pessoa desbloqueada."),
    );
  }
  const naoLidos = useChatsNaoLidos(userId);
  const silenciado = naoLidos.silenciado(id);

  // nomes e fotos: quem participa agora e quem já mandou mensagem (mesmo que tenha saído)
  const autores = [
    ...new Set([
      ...(turma.data?.participantes ?? []),
      ...chat.mensagens.flatMap((m) => (m.autor_id ? [m.autor_id] : [])),
    ]),
  ].sort();
  const pessoas = useQuery({
    queryKey: ["chat-pessoas", id, autores.join(",")],
    enabled: autores.length > 0,
    staleTime: 60_000,
    placeholderData: (anterior) => anterior,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, nome_exibicao, foto_url")
        .in("id", autores);
      if (error) throw error;
      return new Map<string, Pessoa>(
        data.map((p) => [p.id, { nome: p.nome_exibicao, foto: p.foto_url }]),
      );
    },
  });

  // abrir o chat (e cada mensagem nova com a tela à vista) zera as não lidas
  const maisNova = chat.mensagens[0]?.id;
  useEffect(() => {
    if (!souMembro) return;
    const t = setTimeout(() => {
      if (document.visibilityState === "visible") void marcarChatLido(id, queryClient);
    }, 600);
    return () => clearTimeout(t);
  }, [id, souMembro, maisNova, queryClient]);

  const rolagem = useRef<HTMLDivElement>(null);
  const topo = useRef<HTMLDivElement>(null);
  const [longe, setLonge] = useState(false);
  const [novasAbaixo, setNovasAbaixo] = useState(false);
  const [menu, setMenu] = useState<Mensagem | null>(null);
  const [listaAberta, setListaAberta] = useState<string | null>(null);
  const [escolhendoPelada, setEscolhendoPelada] = useState(false);
  const [mais, setMais] = useState(false);
  const [cobrando, setCobrando] = useState(false);

  // a lista que está rolando (fixa embaixo): a mais nova, não encerrada, de pelada por vir
  const ultimaLista = chat.mensagens.find((m) => m.tipo === "lista")?.id;
  const mexidas = chat.mensagens.filter((m) => m.apagada_em || encerrada(m)).length;
  const fixada = useQuery({
    queryKey: ["lista-fixada", id, ultimaLista, mexidas],
    enabled: souMembro,
    queryFn: async () => {
      const { data: listas, error } = await supabase
        .from("mensagens_da_turma")
        .select("match_id, dados")
        .eq("crew_id", id)
        .eq("tipo", "lista")
        .is("apagada_em", null)
        .order("criado_em", { ascending: false })
        .limit(10);
      if (error) throw error;
      const ids = [
        ...new Set(
          listas.flatMap((l) =>
            l.match_id && !(l.dados as { encerrada_em?: string } | null)?.encerrada_em
              ? [l.match_id]
              : [],
          ),
        ),
      ];
      if (ids.length === 0) return null;
      const { data: peladas } = await supabase
        .from("matches")
        .select("id, titulo, data, horario, status")
        .in("id", ids);
      const agora = Date.now();
      const futuras = (peladas ?? []).filter(
        (p) => p.status === "agendada" && new Date(`${p.data}T${p.horario}`).getTime() > agora,
      );
      // a que foi mandada por último entre as que ainda vão acontecer
      return ids.map((i) => futuras.find((p) => p.id === i)).find(Boolean) ?? null;
    },
  });

  // mensagem nova de outra pessoa com a tela rolada pra cima: mostra o "↓ novas mensagens"
  const ultimaVista = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const nova = chat.mensagens[0];
    if (!nova || nova.id === ultimaVista.current) return;
    const primeiraCarga = ultimaVista.current === undefined;
    ultimaVista.current = nova.id;
    if (primeiraCarga) return;
    if (nova.autor_id === userId) irProFim();
    else if (longe) setNovasAbaixo(true);
  }, [chat.mensagens, userId, longe]);

  // chegou no alto da conversa: busca as mais antigas
  useEffect(() => {
    const alvo = topo.current;
    const raiz = rolagem.current;
    if (!alvo || !raiz) return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting && chat.temMais && !chat.carregandoMais) chat.carregarMais();
      },
      { root: raiz, rootMargin: "300px 0px 0px 0px" },
    );
    obs.observe(alvo);
    return () => obs.disconnect();
  }, [chat]);

  function irProFim() {
    rolagem.current?.scrollTo({ top: 0, behavior: "smooth" });
    setNovasAbaixo(false);
  }

  const crew = turma.data?.crew;
  const escudo = urlDaFotoDaTurma(crew?.escudo_url);
  const mapa = pessoas.data ?? new Map<string, Pessoa>();

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[480px] flex-col bg-background">
      <header className="flex items-center gap-3 bg-primary px-3 pt-[max(calc(var(--sa-top)-var(--topo)),0.75rem)] pb-3">
        <button type="button" aria-label={tr("Voltar")} onClick={voltar} className="p-1">
          <ArrowLeft className="size-5 text-primary-foreground" />
        </button>
        {/* abre os jogadores da turma no lugar do chat: o "voltar" de lá não volta pro chat */}
        <Link
          to="/turma/$id"
          params={{ id }}
          search={{ aba: "membros" }}
          replace
          className="flex min-w-0 flex-1 items-center gap-2.5"
        >
          <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint/15">
            {escudo ? (
              <img src={escudo} alt="" className="size-full object-cover" />
            ) : (
              <Users className="size-5 text-mint" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base leading-tight font-extrabold text-primary-foreground">
              {crew?.nome ?? tr("Turma")}
            </span>
            <span className="block text-xs text-mint">
              {turma.data
                ? `${turma.data.participantes.length} ${turma.data.participantes.length === 1 ? tr("participante") : tr("participantes")}`
                : " "}
            </span>
          </span>
        </Link>
        {souMembro && (
          <button
            type="button"
            aria-label={
              silenciado ? tr("Voltar a receber avisos") : tr("Silenciar avisos deste chat")
            }
            onClick={async () => {
              const { error } = await supabase.rpc("silenciar_chat", {
                p_crew_id: id,
                p_silenciar: !silenciado,
              });
              if (error) return void toast.error(tr("Não deu pra mudar os avisos."));
              await queryClient.invalidateQueries({ queryKey: ["chats-nao-lidos"] });
              toast.success(
                silenciado
                  ? tr("Avisos do chat ligados.")
                  : tr("Chat silenciado. Sem avisos no celular."),
              );
            }}
            className="flex size-9 items-center justify-center rounded-full bg-mint/15 text-mint"
          >
            {silenciado ? <BellOff className="size-4" /> : <Bell className="size-4" />}
          </button>
        )}
      </header>

      {turma.isLoading || carregandoSessao ? (
        <div className="flex-1 space-y-3 p-4">
          <Skeleton className="h-10 w-2/3 rounded-2xl" />
          <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
          <Skeleton className="h-16 w-3/4 rounded-2xl" />
        </div>
      ) : !souMembro ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-sm text-muted-foreground">
            {tr("Só quem é da turma participa do chat. Entre na turma pra conversar com a galera.")}
          </p>
          <Button asChild>
            <Link to="/turma/$id" params={{ id }}>
              {tr("Ver a turma")}
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="relative min-h-0 flex-1">
            <div
              ref={rolagem}
              onScroll={(e) => {
                // a lista é de baixo pra cima: 0 é o fim da conversa
                const distante = Math.abs(e.currentTarget.scrollTop) > 300;
                setLonge(distante);
                if (!distante) setNovasAbaixo(false);
              }}
              className="flex h-full flex-col-reverse overflow-y-auto bg-secondary/40 px-3 py-3"
            >
              {chat.carregando ? (
                <div className="space-y-3">
                  <Skeleton className="h-10 w-2/3 rounded-2xl" />
                  <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
                </div>
              ) : chat.mensagens.length === 0 ? (
                <div className="m-auto max-w-[260px] rounded-2xl bg-card p-4 text-center shadow-sm">
                  <p className="text-2xl">👋</p>
                  <p className="mt-1 text-sm font-bold text-foreground">{tr("Chat da turma")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tr(
                      "Combina a pelada, manda a lista, zoa o perna de pau. Só quem é da turma vê.",
                    )}
                  </p>
                </div>
              ) : (
                chat.mensagens.map((m, i) => {
                  const maisNovaQue = chat.mensagens[i - 1];
                  const maisVelha = chat.mensagens[i + 1];
                  const novoDia = !maisVelha || !mesmoDia(maisVelha.criado_em, m.criado_em);
                  const comecaGrupo =
                    novoDia ||
                    maisVelha.autor_id !== m.autor_id ||
                    maisVelha.tipo !== "texto" ||
                    new Date(m.criado_em).getTime() - new Date(maisVelha.criado_em).getTime() >
                      JUNTAR_MS;
                  const fechaGrupo =
                    !maisNovaQue ||
                    maisNovaQue.autor_id !== m.autor_id ||
                    !mesmoDia(maisNovaQue.criado_em, m.criado_em) ||
                    new Date(maisNovaQue.criado_em).getTime() - new Date(m.criado_em).getTime() >
                      JUNTAR_MS;
                  return (
                    <div key={m.id}>
                      {novoDia && (
                        <div className="my-3 flex justify-center">
                          <span className="rounded-full bg-card px-3 py-1 text-[11px] font-semibold text-muted-foreground shadow-sm">
                            {rotuloDoDia(m.criado_em)}
                          </span>
                        </div>
                      )}
                      {m.tipo === "liga" ? (
                        <div className="mt-3 mb-1 space-y-1">
                          <p className="text-center text-[11px] text-muted-foreground">
                            {tr("Liga da turma · {{criado_em}}", { criado_em: hora(m.criado_em) })}
                          </p>
                          <CartaoLiga dados={m.dados} />
                        </div>
                      ) : m.tipo === "pagamento" && m.match_id ? (
                        <div className="mt-3 mb-1 space-y-1">
                          <p className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                            <Wallet className="size-3.5" />
                            {tr("{{voce}} mandou a cobrança · {{criado_em}}", {
                              voce:
                                m.autor_id === userId
                                  ? tr("Você")
                                  : (mapa.get(m.autor_id ?? "")?.nome.split(" ")[0] ??
                                    tr("Alguém")),
                              criado_em: hora(m.criado_em),
                            })}
                            {!m.apagada_em && (m.autor_id === userId || turma.data?.souGestor) && (
                              <button
                                type="button"
                                aria-label={tr("Opções da cobrança")}
                                onClick={() => setMenu(m)}
                                className="ml-1 p-0.5"
                              >
                                <MoreHorizontal className="size-3.5" />
                              </button>
                            )}
                          </p>
                          {m.apagada_em ? (
                            <p className="text-center text-xs text-muted-foreground italic">
                              {tr("Cobrança apagada")}
                            </p>
                          ) : (
                            <CartaoCobranca
                              encerrada={encerrada(m)}
                              matchId={m.match_id}
                              valor={Number((m.dados as { valor?: number } | null)?.valor ?? 0)}
                              moeda={(m.dados as { moeda?: string } | null)?.moeda ?? "BRL"}
                              pix={(m.dados as { pix?: string | null } | null)?.pix ?? null}
                              userId={userId}
                            />
                          )}
                        </div>
                      ) : m.tipo === "lista" && m.match_id ? (
                        <div className="mt-3 mb-1 space-y-1">
                          <p className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                            <ClipboardList className="size-3.5" />
                            {tr("{{voce}} mandou a lista · {{criado_em}}", {
                              voce:
                                m.autor_id === userId
                                  ? tr("Você")
                                  : (mapa.get(m.autor_id ?? "")?.nome.split(" ")[0] ??
                                    tr("Alguém")),
                              criado_em: hora(m.criado_em),
                            })}
                            {!m.apagada_em && (m.autor_id === userId || turma.data?.souGestor) && (
                              <button
                                type="button"
                                aria-label={tr("Opções da lista")}
                                onClick={() => setMenu(m)}
                                className="ml-1 p-0.5"
                              >
                                <MoreHorizontal className="size-3.5" />
                              </button>
                            )}
                          </p>
                          {m.apagada_em ? (
                            <p className="text-center text-xs text-muted-foreground italic">
                              {tr("Lista apagada")}
                            </p>
                          ) : (
                            <CartaoLista
                              matchId={m.match_id}
                              userId={userId}
                              encerrada={encerrada(m)}
                            />
                          )}
                        </div>
                      ) : m.autor_id && bloqueados.has(m.autor_id) ? (
                        <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
                          {tr("Mensagem de pessoa bloqueada ·")}{" "}
                          <button
                            type="button"
                            onClick={() => void bloquear(m.autor_id!, false)}
                            className="font-semibold underline"
                          >
                            {tr("Desbloquear")}
                          </button>
                        </p>
                      ) : (
                        <Balao
                          mensagem={m}
                          meu={m.autor_id === userId}
                          autor={m.autor_id ? mapa.get(m.autor_id) : undefined}
                          mostraNome={comecaGrupo}
                          mostraFoto={fechaGrupo}
                          juntoDoAnterior={!comecaGrupo}
                          onMenu={() => setMenu(m)}
                        />
                      )}
                    </div>
                  );
                })
              )}
              <div ref={topo} className="h-px shrink-0" />
              {chat.carregandoMais && (
                <p className="py-2 text-center text-xs text-muted-foreground">
                  {tr("Carregando...")}
                </p>
              )}
            </div>

            {(novasAbaixo || longe) && (
              <button
                type="button"
                onClick={irProFim}
                className={cn(
                  "absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-card px-3 py-2 text-xs font-bold shadow-lg",
                  novasAbaixo ? "text-primary" : "text-muted-foreground",
                )}
              >
                <ArrowDown className="size-4" />
                {novasAbaixo && tr("Novas mensagens")}
              </button>
            )}
          </div>

          {fixada.data && (
            <ListaFixa
              matchId={fixada.data.id}
              userId={userId}
              onAbrir={() => setListaAberta(fixada.data!.id)}
            />
          )}
          <CampoDeMensagem
            onEnviar={chat.enviar}
            onLista={turma.data?.souGestor ? () => setMais(true) : undefined}
          />
        </>
      )}

      {listaAberta && (
        <Folha titulo={tr("Lista da pelada")} onFechar={() => setListaAberta(null)}>
          <CartaoLista matchId={listaAberta} userId={userId} />
        </Folha>
      )}

      {mais && (
        <Folha titulo={tr("Mandar no chat")} onFechar={() => setMais(false)}>
          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => {
                setMais(false);
                setEscolhendoPelada(true);
              }}
              className="flex items-center gap-3 rounded-2xl bg-card p-4 text-left shadow-sm"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-mint-soft">
                <ClipboardList className="size-5 text-primary" />
              </span>
              <span>
                <span className="block text-sm font-extrabold text-foreground">
                  {tr("Lista de presença")}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {tr("A galera responde Vou ou Não vou e já entra na pelada.")}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMais(false);
                setCobrando(true);
              }}
              className="flex items-center gap-3 rounded-2xl bg-card p-4 text-left shadow-sm"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-tier-ouro/20">
                <Wallet className="size-5 text-amber-700" />
              </span>
              <span>
                <span className="block text-sm font-extrabold text-foreground">
                  {tr("Cobrança da pelada")}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {tr("Valor por pessoa, Pix e quem já pagou.")}
                </span>
              </span>
            </button>
          </div>
        </Folha>
      )}

      {cobrando && <FolhaCobranca crewId={id} onFechar={() => setCobrando(false)} />}

      {escolhendoPelada && (
        <FolhaEnviarLista crewId={id} onFechar={() => setEscolhendoPelada(false)} />
      )}

      {menu && (
        <MenuDaMensagem
          mensagem={menu}
          podeApagar={
            !menu.apagada_em &&
            !menu.pendente &&
            (menu.autor_id === userId || !!turma.data?.souGestor)
          }
          onApagar={() => void chat.apagar(menu.id)}
          podeEncerrar={
            menu.tipo !== "texto" &&
            !menu.apagada_em &&
            !encerrada(menu) &&
            (menu.autor_id === userId || !!turma.data?.souGestor)
          }
          onEncerrar={async () => {
            const { error } = await supabase.rpc("encerrar_mensagem", { p_id: menu.id });
            if (error) return void toast.error(tr("Não deu pra encerrar."));
            toast.success(
              menu.tipo === "lista" ? tr("Lista encerrada.") : tr("Cobrança encerrada."),
            );
          }}
          podeDenunciar={!menu.apagada_em && !!menu.autor_id && menu.autor_id !== userId}
          onDenunciar={() => setDenunciando(menu)}
          nomeDoAutor={menu.autor_id ? mapa.get(menu.autor_id)?.nome.split(" ")[0] : undefined}
          onBloquear={() => menu.autor_id && void bloquear(menu.autor_id, true)}
          onFechar={() => setMenu(null)}
        />
      )}

      {denunciando && (
        <FolhaDenuncia mensagem={denunciando} onFechar={() => setDenunciando(null)} />
      )}
    </div>
  );
}

function Balao({
  mensagem,
  meu,
  autor,
  mostraNome,
  mostraFoto,
  juntoDoAnterior,
  onMenu,
}: {
  mensagem: Mensagem;
  meu: boolean;
  autor: Pessoa | undefined;
  mostraNome: boolean;
  mostraFoto: boolean;
  juntoDoAnterior: boolean;
  onMenu: () => void;
}) {
  const foto = useAvatarUrl(!meu && mostraFoto ? autor?.foto : null);
  const segurar = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soltar = () => {
    if (segurar.current) clearTimeout(segurar.current);
    segurar.current = null;
  };
  const apagada = !!mensagem.apagada_em;

  return (
    <div
      className={cn(
        "flex items-end gap-1.5",
        meu ? "justify-end" : "justify-start",
        juntoDoAnterior ? "mt-0.5" : "mt-2.5",
      )}
    >
      {!meu && (
        <span className="size-7 shrink-0">
          {mostraFoto &&
            (foto ? (
              <img src={foto} alt="" className="size-7 rounded-full object-cover" />
            ) : (
              <span className="flex size-7 items-center justify-center rounded-full bg-mint-soft text-[11px] font-bold text-primary">
                {(autor?.nome ?? "?").slice(0, 1).toUpperCase()}
              </span>
            ))}
        </span>
      )}
      <div
        onPointerDown={() => {
          soltar();
          segurar.current = setTimeout(onMenu, 450);
        }}
        onPointerUp={soltar}
        onPointerLeave={soltar}
        onPointerMove={(e) => {
          if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) soltar();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu();
        }}
        className={cn(
          "max-w-[78%] rounded-2xl px-3 py-1.5 text-sm shadow-sm select-text",
          meu
            ? "rounded-br-md bg-primary text-primary-foreground"
            : "rounded-bl-md bg-card text-foreground",
          mensagem.pendente && "opacity-70",
        )}
      >
        {!meu && mostraNome && (
          <p className="mb-0.5 text-xs font-extrabold text-primary">{autor?.nome ?? "Ex-membro"}</p>
        )}
        {apagada ? (
          <p className={cn("italic", meu ? "text-primary-foreground/70" : "text-muted-foreground")}>
            {tr("Mensagem apagada")}
          </p>
        ) : (
          <p className="break-words whitespace-pre-wrap">{comLinks(mensagem.texto ?? "", meu)}</p>
        )}
        <p
          className={cn(
            "mt-0.5 flex items-center justify-end gap-1 text-[10px]",
            meu ? "text-primary-foreground/60" : "text-muted-foreground",
          )}
        >
          {mensagem.pendente && <Clock className="size-3" />}
          {hora(mensagem.criado_em)}
        </p>
      </div>
    </div>
  );
}

function CampoDeMensagem({
  onEnviar,
  onLista,
}: {
  onEnviar: (texto: string) => Promise<boolean>;
  /** só pro organizador ou ADM: abre o "+" (lista de presença ou cobrança) */
  onLista?: (() => void) | undefined;
}) {
  const [texto, setTexto] = useState("");
  const campo = useRef<HTMLTextAreaElement>(null);
  // no computador o Enter manda (Shift+Enter quebra a linha); no celular o Enter quebra a linha
  const tecladoFisico =
    typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches;

  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [texto]);

  function mandar() {
    const atual = texto.trim();
    if (!atual) return;
    setTexto("");
    campo.current?.focus();
    void onEnviar(atual).then((ok) => {
      if (!ok) setTexto((t) => t || atual);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        mandar();
      }}
      className="flex items-end gap-2 border-t border-border bg-card px-3 pt-2 pb-[max(var(--sa-bottom),0.5rem)]"
    >
      {onLista && (
        <button
          type="button"
          aria-label={tr("Mandar lista ou cobrança")}
          onClick={onLista}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-mint-soft text-primary"
        >
          <Plus className="size-5" strokeWidth={2.5} />
        </button>
      )}
      <textarea
        ref={campo}
        value={texto}
        rows={1}
        maxLength={2000}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (tecladoFisico && e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            mandar();
          }
        }}
        placeholder={tr("Mensagem")}
        aria-label={tr("Mensagem")}
        className="max-h-32 min-h-10 flex-1 resize-none rounded-2xl border border-input bg-background px-3.5 py-2 text-base leading-snug outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      />
      <button
        type="submit"
        aria-label={tr("Enviar")}
        disabled={!texto.trim()}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-mint transition-opacity disabled:opacity-40"
      >
        <SendHorizontal className="size-5" />
      </button>
    </form>
  );
}

function MenuDaMensagem({
  mensagem,
  podeApagar,
  onApagar,
  podeEncerrar,
  onEncerrar,
  podeDenunciar,
  onDenunciar,
  nomeDoAutor,
  onBloquear,
  onFechar,
}: {
  mensagem: Mensagem;
  podeApagar: boolean;
  onApagar: () => void;
  /** lista ou cobrança: fecha pra novas respostas e libera mandar outra */
  podeEncerrar: boolean;
  onEncerrar: () => Promise<void>;
  /** mensagem de outra pessoa: denunciar e bloquear quem mandou */
  podeDenunciar: boolean;
  onDenunciar: () => void;
  nomeDoAutor: string | undefined;
  onBloquear: () => void;
  onFechar: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [confirmandoBloqueio, setConfirmandoBloqueio] = useState(false);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={tr("Opções da mensagem")}
        className="w-full max-w-[480px] space-y-2 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        {mensagem.texto && !mensagem.apagada_em && (
          <p className="line-clamp-3 rounded-2xl bg-secondary/60 px-3 py-2 text-sm text-foreground">
            {mensagem.texto}
          </p>
        )}
        {mensagem.texto && !mensagem.apagada_em && (
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(mensagem.texto ?? "")
                .then(() => toast.success(tr("Copiado.")));
              onFechar();
            }}
          >
            <Copy className="mr-2 size-4" /> {tr("Copiar")}
          </Button>
        )}
        {podeDenunciar && (
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => {
              onDenunciar();
              onFechar();
            }}
          >
            <Flag className="mr-2 size-4" /> {tr("Denunciar mensagem")}
          </Button>
        )}
        {podeDenunciar &&
          (confirmandoBloqueio ? (
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => {
                onBloquear();
                onFechar();
              }}
            >
              <Ban className="mr-2 size-4" />{" "}
              {tr("Bloquear {{nomeDoAutor}} mesmo", {
                nomeDoAutor: nomeDoAutor ?? tr("essa pessoa"),
              })}
            </Button>
          ) : (
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setConfirmandoBloqueio(true)}
            >
              <Ban className="mr-2 size-4" />{" "}
              {tr("Bloquear {{nomeDoAutor}}", { nomeDoAutor: nomeDoAutor ?? tr("essa pessoa") })}
            </Button>
          ))}
        {podeEncerrar && (
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => {
              void onEncerrar();
              onFechar();
            }}
          >
            <CircleSlash className="mr-2 size-4" />{" "}
            {mensagem.tipo === "lista" ? tr("Encerrar lista") : tr("Encerrar cobrança")}
          </Button>
        )}
        {podeApagar &&
          (confirmando ? (
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => {
                onApagar();
                onFechar();
              }}
            >
              <Trash2 className="mr-2 size-4" /> {tr("Apagar pra todo mundo")}
            </Button>
          ) : (
            <Button
              variant="outline"
              className="w-full justify-start text-destructive"
              onClick={() => setConfirmando(true)}
            >
              <Trash2 className="mr-2 size-4" /> {tr("Apagar")}
            </Button>
          ))}
        <Button variant="ghost" className="w-full" onClick={onFechar}>
          {tr("Fechar")}
        </Button>
      </div>
    </div>
  );
}

function Folha({
  titulo,
  children,
  onFechar,
}: {
  titulo: string;
  children: ReactNode;
  onFechar: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={titulo}
        className="max-h-[88dvh] w-full max-w-[480px] space-y-3 overflow-y-auto rounded-t-3xl bg-background p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-foreground">{titulo}</h2>
          <button type="button" aria-label={tr("Fechar")} onClick={onFechar} className="p-1">
            <X className="size-5 text-muted-foreground" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** O organizador ou ADM escolhe uma das próximas peladas da turma e manda a lista no chat. */
function FolhaEnviarLista({ crewId, onFechar }: { crewId: string; onFechar: () => void }) {
  const [enviando, setEnviando] = useState<string | null>(null);
  const peladas = useQuery({
    queryKey: ["proximas-da-turma", crewId],
    queryFn: async () => {
      const hoje = new Date();
      const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
      const { data, error } = await supabase
        .from("matches")
        .select("id, titulo, data, horario, local")
        .eq("crew_id", crewId)
        .eq("status", "agendada")
        .gte("data", dia)
        .order("data")
        .order("horario")
        .limit(10);
      if (error) throw error;
      return data.filter((p) => new Date(`${p.data}T${p.horario}`).getTime() > Date.now());
    },
  });

  async function enviar(matchId: string) {
    setEnviando(matchId);
    const { error } = await supabase.rpc("enviar_lista", { p_match_id: matchId });
    setEnviando(null);
    if (error) {
      toast.error(
        /começou|organizador|rolando/.test(error.message)
          ? trErro(error.message)
          : tr("Não deu pra mandar a lista."),
      );
      return;
    }
    toast.success(tr("Lista mandada no chat."));
    onFechar();
  }

  return (
    <Folha titulo={tr("Mandar lista de presença")} onFechar={onFechar}>
      <p className="text-xs text-muted-foreground">
        {tr(
          'A galera recebe o aviso e responde "Vou" ou "Não vou" ali mesmo. Quem vai já entra na pelada.',
        )}
      </p>
      {peladas.isLoading ? (
        <Skeleton className="h-24 w-full rounded-2xl" />
      ) : (peladas.data ?? []).length === 0 ? (
        <p className="rounded-2xl bg-card p-4 text-center text-sm text-muted-foreground">
          {tr("Nenhuma pelada marcada nessa turma. Crie uma no + da barra de baixo.")}
        </p>
      ) : (
        <div className="divide-y divide-border rounded-2xl bg-card shadow-sm">
          {(peladas.data ?? []).map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={!!enviando}
              onClick={() => void enviar(p.id)}
              className="flex w-full items-center gap-3 px-3 py-3 text-left disabled:opacity-50"
            >
              <ClipboardList className="size-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-foreground">{p.titulo}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {quandoDaPelada(p.data, p.horario)} · {p.local}
                </span>
              </span>
              <span className="text-xs font-bold text-primary">
                {enviando === p.id ? tr("Mandando...") : tr("Mandar")}
              </span>
            </button>
          ))}
        </div>
      )}
    </Folha>
  );
}

const MOTIVOS = ["Ofensa ou xingamento", "Assédio ou ameaça", "Spam ou golpe", "Outro motivo"];

/** Denunciar uma mensagem: os administradores da turma ficam sabendo; com 3 denúncias, ela some. */
function FolhaDenuncia({ mensagem, onFechar }: { mensagem: Mensagem; onFechar: () => void }) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    if (!motivo) return;
    setEnviando(true);
    const { error } = await supabase.rpc("denunciar_mensagem", {
      p_id: mensagem.id,
      p_motivo: motivo,
    });
    setEnviando(false);
    if (error) {
      toast.error(
        /[áéíóúãõç]/i.test(error.message) ? tr(error.message) : tr("Não deu pra denunciar."),
      );
      return;
    }
    toast.success(tr("Denúncia enviada. Os administradores da turma vão olhar."));
    onFechar();
  }

  return (
    <Folha titulo={tr("Denunciar mensagem")} onFechar={onFechar}>
      {mensagem.texto && (
        <p className="line-clamp-3 rounded-2xl bg-card px-3 py-2 text-sm text-foreground">
          {mensagem.texto}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {tr(
          "A denúncia é anônima. Os administradores da turma recebem o aviso, e com 3 denúncias a mensagem some pra todo mundo.",
        )}
      </p>
      <div className="grid gap-2">
        {MOTIVOS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMotivo(m)}
            className={cn(
              "rounded-xl border px-3 py-2.5 text-left text-sm font-semibold",
              motivo === m
                ? "border-primary bg-mint-soft text-primary"
                : "border-border bg-card text-foreground",
            )}
          >
            {tr(m)}
          </button>
        ))}
      </div>
      <Button className="w-full" disabled={!motivo || enviando} onClick={() => void enviar()}>
        {enviando ? tr("Enviando...") : tr("Enviar denúncia")}
      </Button>
    </Folha>
  );
}
