import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowLeftRight,
  Flag,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useSession } from "@/hooks/use-session";
import { useVoltar } from "@/hooks/use-voltar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  liberarAudio,
  manterTelaLigada,
  soltarTela,
  pararAlarme,
  tocarAlarme,
  vibrar,
} from "@/lib/placar/alarme";
import { TabelaTimes } from "@/components/goating/tabela-times";
import { TelaAoVivo } from "@/components/goating/placar-ao-vivo";
import { usePlacarAoVivo } from "@/hooks/use-placar-ao-vivo";
import { TourDoPlacar } from "@/components/goating/tutorial/tours-da-pelada";
import { EntradaDeJogador } from "@/components/goating/entrada-de-jogador";
import { carregarElenco, podeGerirPelada, type LinhaElenco } from "@/lib/placar/dados";
import { goleirosFixosLigados } from "@/lib/placar/sorteio";
import {
  NOME_DO_LANCE,
  TIPOS_DE_LANCE,
  ajustarVencedor,
  colocarNoLado,
  comGoleiro,
  corDoTime,
  decorridoMs,
  ehEstadoPlacar,
  estadoVazio,
  filaDeEspera,
  formatarRelogio,
  goleiroPelaPosicao,
  jogoAtual,
  jogoFinal,
  montarPayload,
  nomeDoTime,
  placarDoJogo,
  placarDosPenaltis,
  saldoDosJogadores,
  sugerirProximo,
  tabelaDosTimes,
  tirarDoJogo,
  type Contagem,
  type CorDeTime,
  type EstadoPlacar,
  type Jogo,
  type Lado,
  type TipoDeLance,
} from "@/lib/placar/estado";
import { tr } from "@/lib/idioma";

/** Cor de cada lance nas marcas e na lista (classes completas pro Tailwind enxergar). */
const COR_DO_LANCE: Record<TipoDeLance, string> = {
  assistencia: "bg-emerald-500",
  defesa: "bg-sky-500",
  amarelo: "bg-yellow-400",
  azul: "bg-blue-600",
  vermelho: "bg-red-600",
};

export const Route = createFileRoute("/pelada/$id_/placar")({
  ssr: false,
  head: () => ({ meta: [{ title: tr("Placar · Goating") }] }),
  component: PlacarDaPelada,
});

const chaveLocal = (id: string) => `goating-placar-${id}`;

function lerLocal(id: string): EstadoPlacar | null {
  try {
    const salvo: unknown = JSON.parse(localStorage.getItem(chaveLocal(id)) ?? "null");
    return ehEstadoPlacar(salvo) ? salvo : null;
  } catch {
    return null;
  }
}

function PlacarDaPelada() {
  const { id } = useParams({ from: "/pelada/$id_/placar" });
  const { userId, carregando } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const voltar = useVoltar(
    () => void navigate({ to: "/pelada/$id", params: { id }, replace: true }),
  );

  const consulta = useQuery({
    queryKey: ["placar", id, userId],
    enabled: !!userId,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      const { data: pelada, error } = await supabase
        .from("matches")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!pelada) return null;
      const [elenco, podeGerir] = await Promise.all([
        carregarElenco(id),
        podeGerirPelada(pelada, userId!),
      ]);
      return { pelada, elenco, podeGerir };
    },
  });

  const [estado, setEstado] = useState<EstadoPlacar | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [alarme, setAlarme] = useState(false);
  const [proximo, setProximo] = useState<[number, number] | null>(null);
  const [folha, setFolha] = useState<
    | { tipo: "encerrar" }
    | { tipo: "autor"; golId: string }
    | { tipo: "reforco"; lado: Lado }
    | { tipo: "finalizar" }
    | { tipo: "lance"; lado: Lado; memberId: string; trocando?: boolean }
    | { tipo: "fim-dos-penaltis" }
    | { tipo: "editar-jogo"; jogoId: string }
    | { tipo: "goleiro"; lado: Lado }
    | { tipo: "assumir" }
    | { tipo: "zerar" }
    | null
  >(null);
  // quem entrou no elenco com o jogo rolando (a consulta do elenco é carregada uma vez só)
  const [elencoLocal, setElencoLocal] = useState<LinhaElenco[] | null>(null);
  const [salvando, setSalvando] = useState(false);
  // gol que acabou de sair: a faixa pergunta de quem foi a assistência
  const [golRecente, setGolRecente] = useState<{ golId: string; lado: Lado } | null>(null);
  const ultimoToque = useRefDeToque();

  const dados = consulta.data;
  const souOrganizador = !!dados?.podeGerir;

  // Um marcador por pelada: dois celulares marcando ao mesmo tempo apagavam um ao outro.
  // null = conferindo; false = outro está marcando (este aparelho só assiste).
  const [marcando, setMarcando] = useState<boolean | null>(null);
  const corrigindoPelada = dados?.pelada.status === "finalizada";
  useEffect(() => {
    if (!dados?.podeGerir || marcando !== null) return;
    // corrigir pelada finalizada não disputa com ninguém
    if (dados.pelada.status === "finalizada") {
      setMarcando(true);
      return;
    }
    void supabase
      .rpc("assumir_placar", { p_match_id: id, p_so_se_livre: true })
      .then(({ data, error }) => setMarcando(error ? true : data === userId));
  }, [dados, marcando, id, userId]);
  const assistindo = marcando === false;
  const aoVivo = usePlacarAoVivo(id, assistindo);

  // O aparelho é a fonte da verdade durante o jogo (quadra costuma ter sinal ruim);
  // o banco guarda uma cópia pra recuperar se trocar de aparelho.
  useEffect(() => {
    if (!dados || estado) return;
    const doBanco = ehEstadoPlacar(dados.pelada.placar_estado) ? dados.pelada.placar_estado : null;
    // corrigindo a pelada já salva, vale o que está no banco (pode ter sido corrigida em outro
    // aparelho); o rascunho do aparelho só entra se o banco não tiver nada
    const carregado =
      dados.pelada.status === "finalizada"
        ? (doBanco ?? lerLocal(id) ?? estadoVazio())
        : (lerLocal(id) ?? doBanco ?? estadoVazio());
    // Pelada finalizada só se corrige: jogo aberto ali (começado por engano) não vale e sai.
    // O que conta na pelada é o que foi encerrado e salvo.
    setEstado(
      dados.pelada.status === "finalizada"
        ? { ...carregado, jogos: carregado.jogos.filter((j) => j.encerrado) }
        : carregado,
    );
  }, [dados, estado, id]);

  const sincronizado = useRef<string | null>(null);
  useEffect(() => {
    if (!estado || !souOrganizador || marcando !== true) return;
    const texto = JSON.stringify(estado);
    try {
      localStorage.setItem(chaveLocal(id), texto);
    } catch {
      // armazenamento cheio ou bloqueado: segue só na memória e na cópia do banco
    }
    if (sincronizado.current === null) {
      sincronizado.current = texto;
      return;
    }
    if (sincronizado.current === texto) return;
    const espera = setTimeout(() => {
      const gravar = supabase
        .from("matches")
        .update({ placar_estado: estado as unknown as Json })
        .eq("id", id);
      // na correção não tem marcador; com a bola rolando só grava quem está marcando
      void (corrigindoPelada ? gravar : gravar.eq("placar_marcador", userId!))
        .select("id")
        .then(({ data, error }) => {
          if (error) return;
          if (data.length === 0) {
            // outro administrador assumiu: este aparelho para de gravar e passa a assistir
            setMarcando(false);
            toast(tr("Outra pessoa assumiu o placar"), {
              description: tr("Daqui pra frente você acompanha ao vivo."),
            });
            return;
          }
          sincronizado.current = texto;
        });
    }, 2000);
    return () => clearTimeout(espera);
  }, [estado, id, souOrganizador, marcando, corrigindoPelada, userId]);

  /** Vira o marcador: o placar daqui passa a ser o do banco (o que o outro marcou até agora). */
  async function assumirPlacar() {
    const { data, error } = await supabase.rpc("assumir_placar", { p_match_id: id });
    if (error || data !== userId) {
      toast.error(tr("Não deu pra assumir o placar. Confere a internet."));
      return;
    }
    const { data: linha } = await supabase
      .from("matches")
      .select("placar_estado")
      .eq("id", id)
      .maybeSingle();
    const doBanco = ehEstadoPlacar(linha?.placar_estado) ? linha.placar_estado : estadoVazio();
    try {
      localStorage.removeItem(chaveLocal(id));
    } catch {
      // sem acesso ao armazenamento: segue com o do banco
    }
    sincronizado.current = JSON.stringify(doBanco);
    setEstado(doBanco);
    setMarcando(true);
    toast.success(tr("Agora quem marca é você."));
  }

  const atual = estado ? jogoAtual(estado) : null;
  const rodando = !!atual?.iniciadoEm;
  const limiteMs = (dados?.pelada.minutos_tempo ?? 30) * 60_000;

  useEffect(() => {
    if (!rodando) return;
    void manterTelaLigada();
    const tique = setInterval(() => setAgora(Date.now()), 250);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void manterTelaLigada();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(tique);
      document.removeEventListener("visibilitychange", aoVoltar);
      soltarTela();
    };
  }, [rodando]);

  // Acabou o tempo: apita até alguém parar.
  useEffect(() => {
    if (!atual || !rodando || atual.alarmado || decorridoMs(atual, agora) < limiteMs) return;
    mudarAtual((j) => ({ ...j, alarmado: true }));
    tocarAlarme();
    setAlarme(true);
  }, [atual, rodando, agora, limiteMs]);

  useEffect(() => () => pararAlarme(), []);

  // a pergunta da assistência some sozinha: ninguém é obrigado a responder
  useEffect(() => {
    if (!golRecente) return;
    const espera = setTimeout(() => setGolRecente(null), 20_000);
    return () => clearTimeout(espera);
  }, [golRecente]);

  if (
    carregando ||
    consulta.isLoading ||
    (dados && !estado) ||
    (souOrganizador && marcando === null)
  ) {
    return (
      <div className="app-shell space-y-3 p-4">
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }
  if (!dados || !estado || !souOrganizador) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {consulta.isError
            ? tr("Não conseguimos carregar o placar.")
            : dados
              ? tr("Só o organizador ou um administrador da turma marca o placar.")
              : tr("Essa pelada não existe mais.")}
        </p>
        <Button asChild>
          <Link to="/pelada/$id" params={{ id }}>
            {tr("Voltar pra pelada")}
          </Link>
        </Button>
      </div>
    );
  }

  // ───────────── Outro está marcando: só assiste ─────────────
  if (assistindo) {
    return (
      <div className="app-shell flex min-h-dvh flex-col">
        <header className="flex items-center gap-3 bg-primary px-4 py-3">
          <button type="button" aria-label={tr("Voltar")} onClick={voltar}>
            <ArrowLeft className="size-5 text-primary-foreground" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-base font-extrabold text-primary-foreground">
            {dados.pelada.titulo}
          </h1>
        </header>
        <div className="space-y-4 p-4">
          <section className="space-y-2 rounded-2xl bg-mint-soft p-4">
            <p className="text-sm font-bold text-primary">
              {aoVivo.data?.marcador
                ? tr("{{marcador}} está marcando o placar", { marcador: aoVivo.data.marcador })
                : tr("Outra pessoa está marcando o placar")}
            </p>
            <p className="text-xs text-primary">
              {tr(
                "Pra não apagar o que ele marcou, aqui você só acompanha. Se o celular dele morreu, assuma: o placar continua de onde parou.",
              )}
            </p>
            <Button className="w-full" onClick={() => setFolha({ tipo: "assumir" })}>
              {tr("Assumir o placar")}
            </Button>
          </section>
          {aoVivo.data ? (
            <TelaAoVivo dados={aoVivo.data} />
          ) : (
            <Skeleton className="h-56 w-full rounded-2xl" />
          )}
        </div>
        {folha?.tipo === "assumir" && (
          <Folha titulo={tr("Assumir o placar?")} onFechar={() => setFolha(null)}>
            <p className="text-sm text-muted-foreground">
              {tr(
                "Quem está marcando agora deixa de conseguir salvar. Combina com ele antes, pra ninguém marcar gol no celular errado.",
              )}
            </p>
            <Button
              className="w-full"
              onClick={() => {
                setFolha(null);
                void assumirPlacar();
              }}
            >
              {tr("Assumir o placar")}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setFolha(null)}>
              {tr("Só acompanhar")}
            </Button>
          </Folha>
        )}
      </div>
    );
  }

  const { pelada } = dados;
  const elenco = elencoLocal ?? dados.elenco;
  const numTimes = pelada.num_times;
  const jaComecou = new Date(`${pelada.data}T${pelada.horario}`).getTime() <= Date.now();
  const nomeTime = (time: number) => nomeDoTime(pelada.nomes_times, time);
  const corTime = (time: number) => corDoTime(time, pelada.cores_times);
  const nomeJogador = (memberId: string | null) =>
    memberId
      ? (elenco.find((j) => j.memberId === memberId)?.nome ?? tr("Jogador"))
      : tr("Sem autor / contra");
  const encerrados = estado.jogos.filter((j) => j.encerrado);
  const posicaoDe = (memberId: string) => elenco.find((j) => j.memberId === memberId)?.posicao;
  // goleiros fixos: sem time, um em cada gol. A ordem guardada no placar diz quem fica em qual
  // lado (o "trocar" inverte); goleiro novo entra no fim.
  const goleirosDoElenco = elenco.filter((j) => j.posicao === "GOL").map((j) => j.memberId);
  const ordemGuardada = (estado.coringas ?? []).filter((m) => goleirosDoElenco.includes(m));
  const coringas = goleirosFixosLigados(pelada.goleiros_fixos, numTimes, goleirosDoElenco.length)
    ? [...ordemGuardada, ...goleirosDoElenco.filter((m) => !ordemGuardada.includes(m))]
    : [];

  function mudarAtual(fn: (jogo: Jogo) => Jogo) {
    setEstado((e) => {
      if (!e) return e;
      const ultimo = e.jogos.at(-1);
      if (!ultimo || ultimo.encerrado) return e;
      return { ...e, jogos: [...e.jogos.slice(0, -1), fn(ultimo)] };
    });
  }

  function silenciar() {
    pararAlarme();
    setAlarme(false);
  }

  function iniciarJogo(times: [number, number]) {
    liberarAudio();
    const doTime = (time: number) =>
      elenco
        .filter((j) => j.time === time && !coringas.includes(j.memberId))
        .map((j) => j.memberId);
    const lados: [string[], string[]] = [doTime(times[0]), doTime(times[1])];
    if (lados[0].length === 0 || lados[1].length === 0) {
      toast.error(tr("Um dos times está sem jogador. Ajusta em “Editar times”."));
      return;
    }
    // goleiro fixo joga o jogo pelo lado do gol dele: conta sofridos, vitória e derrota ali
    const [golA, golB] = coringas;
    if (golA) lados[0] = [golA, ...lados[0]];
    if (golB) lados[1] = [golB, ...lados[1]];
    setEstado((e) => ({
      ...(e ?? estadoVazio()),
      ...(coringas.length ? { coringas } : {}),
      jogos: [
        ...(e?.jogos ?? []),
        {
          id: crypto.randomUUID(),
          times,
          lados,
          gols: [],
          tempo: 1,
          acumuladoMs: 0,
          iniciadoEm: null,
          alarmado: false,
          duracaoMs: 0,
          encerrado: false,
          vencedor: null,
          // o jogador "GOL" de cada time já entra como goleiro (dá pra trocar no placar)
          goleiros: [
            golA ?? goleiroPelaPosicao(lados[0], posicaoDe),
            golB ?? goleiroPelaPosicao(lados[1], posicaoDe),
          ],
        },
      ],
    }));
    setProximo(null);
    if (pelada.status === "agendada") {
      // tira a pelada do feed e fecha a entrada de gente nova enquanto a bola rola
      void supabase
        .from("matches")
        .update({ status: "em_andamento" })
        .eq("id", id)
        .eq("status", "agendada");
    }
    window.scrollTo({ top: 0 });
  }

  function alternarRelogio() {
    liberarAudio();
    silenciar();
    mudarAtual((j) =>
      j.iniciadoEm
        ? { ...j, acumuladoMs: decorridoMs(j), iniciadoEm: null }
        : { ...j, iniciadoEm: Date.now() },
    );
    setAgora(Date.now());
  }

  function proximoTempo() {
    silenciar();
    mudarAtual((j) => ({
      ...j,
      tempo: j.tempo + 1,
      duracaoMs: j.duracaoMs + decorridoMs(j),
      acumuladoMs: 0,
      iniciadoEm: null,
      alarmado: false,
    }));
  }

  function marcarGol(lado: Lado, memberId: string | null) {
    if (!atual || !ultimoToque()) return;
    const golId = crypto.randomUUID();
    const [a, b] = placarDoJogo(atual);
    const novoPlacar: [number, number] = lado === 0 ? [a + 1, b] : [a, b + 1];
    mudarAtual((j) => ({
      ...j,
      gols: [
        ...j.gols,
        {
          id: golId,
          lado,
          memberId,
          tempo: j.tempo,
          minuto: Math.floor(decorridoMs(j) / 60_000) + 1,
        },
      ],
    }));
    vibrar(80);
    toast(tr("Gol de {{memberId}}", { memberId: nomeJogador(memberId) }), {
      description: `${nomeTime(atual.times[0])} ${novoPlacar[0]} × ${novoPlacar[1]} ${nomeTime(atual.times[1])}`,
      duration: 9000,
      action: { label: tr("Desfazer"), onClick: () => apagarGol(golId) },
    });
    // gol contra / sem autor não tem assistência
    setGolRecente(memberId ? { golId, lado } : null);
    if (pelada.gols_limite && novoPlacar[lado] >= pelada.gols_limite)
      setFolha({ tipo: "encerrar" });
  }

  function apagarGol(golId: string) {
    // a assistência daquele gol vai embora junto
    mudarAtual((j) => ({
      ...j,
      gols: j.gols.filter((g) => g.id !== golId),
      lances: (j.lances ?? []).filter((l) => l.golId !== golId),
    }));
    setGolRecente((g) => (g?.golId === golId ? null : g));
  }

  /** Assistência, defesa épica ou cartão. `golId` liga a assistência ao gol que ela serviu. */
  function marcarLance(tipo: TipoDeLance, lado: Lado, memberId: string, golId?: string) {
    if (!atual) return;
    const lanceId = crypto.randomUUID();
    mudarAtual((j) => ({
      ...j,
      lances: [
        ...(j.lances ?? []),
        {
          id: lanceId,
          tipo,
          lado,
          memberId,
          tempo: j.tempo,
          minuto: Math.floor(decorridoMs(j) / 60_000) + 1,
          ...(golId ? { golId } : {}),
        },
      ],
    }));
    setFolha(null);
    setGolRecente(null);
    toast(`${tr(NOME_DO_LANCE[tipo])}: ${nomeJogador(memberId)}`, {
      duration: 6000,
      action: { label: tr("Desfazer"), onClick: () => apagarLance(lanceId) },
    });
  }

  function apagarLance(lanceId: string) {
    mudarAtual((j) => ({ ...j, lances: (j.lances ?? []).filter((l) => l.id !== lanceId) }));
  }

  // ───────────── Disputa de pênaltis ─────────────
  function irProsPenaltis() {
    silenciar();
    setGolRecente(null);
    // o relógio para: o tempo normal acabou
    mudarAtual((j) => ({
      ...j,
      duracaoMs: j.duracaoMs + decorridoMs(j),
      acumuladoMs: 0,
      iniciadoEm: null,
      penaltis: { gols: [], contaNaArtilharia: true },
    }));
    setFolha(null);
    window.scrollTo({ top: 0 });
  }

  function marcarPenalti(lado: Lado, memberId: string | null) {
    if (!atual?.penaltis || !ultimoToque()) return;
    const penaltiId = crypto.randomUUID();
    const [a, b] = placarDosPenaltis(atual) ?? [0, 0];
    const novo: [number, number] = lado === 0 ? [a + 1, b] : [a, b + 1];
    mudarAtual((j) =>
      j.penaltis
        ? {
            ...j,
            penaltis: {
              ...j.penaltis,
              gols: [...j.penaltis.gols, { id: penaltiId, lado, memberId }],
            },
          }
        : j,
    );
    vibrar(80);
    toast(tr("Pênalti de {{memberId}}", { memberId: nomeJogador(memberId) }), {
      description: `${nomeTime(atual.times[0])} ${novo[0]} × ${novo[1]} ${nomeTime(atual.times[1])}`,
      duration: 6000,
      action: { label: tr("Desfazer"), onClick: () => apagarPenalti(penaltiId) },
    });
  }

  function apagarPenalti(penaltiId: string) {
    mudarAtual((j) =>
      j.penaltis
        ? {
            ...j,
            penaltis: { ...j.penaltis, gols: j.penaltis.gols.filter((g) => g.id !== penaltiId) },
          }
        : j,
    );
  }

  function contarPenaltisNaArtilharia(conta: boolean) {
    mudarAtual((j) =>
      j.penaltis ? { ...j, penaltis: { ...j.penaltis, contaNaArtilharia: conta } } : j,
    );
  }

  /** Desiste da disputa e volta pro jogo, como se não tivesse ido pros pênaltis. */
  function cancelarPenaltis() {
    mudarAtual((j) => ({ ...j, penaltis: null }));
    setFolha(null);
  }

  /** Troca só quem fez o gol: o gol continua do time que marcou, e o placar não muda. */
  function trocarAutor(golId: string, _lado: Lado, memberId: string | null) {
    mudarAtual((j) => ({
      ...j,
      gols: j.gols.map((g) => (g.id === golId ? { ...g, memberId } : g)),
    }));
    setFolha(null);
  }

  function reforcar(lado: Lado, memberId: string) {
    mudarAtual((j) => colocarNoLado(j, memberId, lado));
    setFolha(null);
  }

  /** Quem entrou e não estava no elenco do dia passa a estar (a tela de times já gravou). */
  function incluirNoElenco(linha: LinhaElenco) {
    setElencoLocal((atualizado) => {
      const lista = atualizado ?? elenco;
      return lista.some((j) => j.memberId === linha.memberId) ? lista : [...lista, linha];
    });
  }

  /**
   * Passa o jogador pro outro lado do jogo que está rolando. "Daqui pra frente" muda também o
   * time dele no elenco do dia, e os próximos jogos já começam com ele no time novo.
   */
  async function passarProOutroLado(memberId: string, lado: Lado, daquiPraFrente: boolean) {
    if (!atual) return;
    const outro: Lado = lado === 0 ? 1 : 0;
    const timeNovo = atual.times[outro];
    reforcar(outro, memberId);
    toast(
      tr("{{memberId}} foi pro {{timeNovo}}", {
        memberId: nomeJogador(memberId),
        timeNovo: nomeTime(timeNovo),
      }),
      {
        description: daquiPraFrente ? tr("Daqui pra frente.") : tr("Só neste jogo."),
      },
    );
    if (!daquiPraFrente) return;
    setElencoLocal((atualizado) =>
      (atualizado ?? elenco).map((j) => (j.memberId === memberId ? { ...j, time: timeNovo } : j)),
    );
    const { error } = await supabase
      .from("match_players")
      .update({ time: timeNovo })
      .eq("match_id", id)
      .eq("member_id", memberId);
    if (error)
      toast.error(tr("Mudou neste jogo, mas não deu pra salvar o time novo. Confere a internet."));
  }

  /** Mexe num jogo já encerrado (lista "Jogos de hoje" ou "Corrigir placar"). */
  function mudarJogo(jogoId: string, fn: (jogo: Jogo) => Jogo) {
    setEstado((e) =>
      e ? { ...e, jogos: e.jogos.map((j) => (j.id === jogoId ? ajustarVencedor(fn(j)) : j)) } : e,
    );
  }

  function encerrarJogo(vencedor: Lado | null) {
    silenciar();
    mudarAtual((j) => ({
      ...j,
      duracaoMs: j.duracaoMs + decorridoMs(j),
      acumuladoMs: 0,
      iniciadoEm: null,
      encerrado: true,
      vencedor,
    }));
    setFolha(null);
    window.scrollTo({ top: 0 });
  }

  /** Goleiros fixos trocam de gol: quem pegava de um lado passa pro outro. */
  function trocarGoleirosDeGol() {
    if (coringas.length < 2) return;
    setEstado((e) =>
      e ? { ...e, coringas: [coringas[1]!, coringas[0]!, ...coringas.slice(2)] } : e,
    );
  }

  /**
   * Apaga todos os jogos (teste, pelada que não aconteceu). Times, nomes e cores ficam.
   * Só existe antes de finalizar: nada disso chegou na tabela da turma.
   */
  async function recomecarDoZero() {
    setEstado((e) => ({ ...estadoVazio(), ...(e?.coringas ? { coringas: e.coringas } : {}) }));
    setProximo(null);
    setFolha(null);
    if (pelada.status === "em_andamento") {
      // volta pro feed e reabre a entrada, como antes do primeiro jogo
      await supabase
        .from("matches")
        .update({ status: "agendada" })
        .eq("id", id)
        .eq("status", "em_andamento");
      await queryClient.invalidateQueries({ queryKey: ["placar", id] });
      await queryClient.invalidateQueries({ queryKey: ["pelada", id] });
    }
    toast.success(tr("Placar zerado. Os times continuam prontos."));
  }

  function reabrirUltimo() {
    setEstado((e) => {
      const ultimo = e?.jogos.at(-1);
      if (!e || !ultimo?.encerrado) return e;
      return {
        ...e,
        jogos: [...e.jogos.slice(0, -1), { ...ultimo, encerrado: false, vencedor: null }],
      };
    });
  }

  async function finalizarPelada() {
    if (!estado) return;
    setSalvando(true);
    const contagem: Contagem = pelada.contagem_vitoria === "por_dia" ? "por_dia" : "por_jogo";
    const { error: erroCopia } = await supabase
      .from("matches")
      .update({ placar_estado: estado as unknown as Json })
      .eq("id", id);
    const { error } = erroCopia
      ? { error: erroCopia }
      : await supabase.rpc("salvar_placar", {
          p_match_id: id,
          p_payload: montarPayload(estado, contagem) as unknown as Json,
        });
    setSalvando(false);
    if (error) {
      toast.error(
        tr(
          "Não deu pra salvar. O placar continua guardado no aparelho — tenta de novo com internet.",
        ),
      );
      return;
    }
    try {
      localStorage.removeItem(chaveLocal(id));
    } catch {
      // sem acesso ao armazenamento: nada a limpar
    }
    await queryClient.invalidateQueries({ queryKey: ["pelada", id] });
    await navigate({ to: "/pelada/$id/resumo", params: { id }, replace: true });
  }

  // pelada já finalizada: a tela serve só pra corrigir os jogos que aconteceram
  const corrigindo = pelada.status === "finalizada";

  const cabecalho = (
    <header className="flex items-center gap-3 bg-primary px-4 py-3">
      <button type="button" aria-label={tr("Voltar")} onClick={voltar}>
        <ArrowLeft className="size-5 text-primary-foreground" />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-base font-extrabold text-primary-foreground">
        {pelada.titulo}
      </h1>
      {corrigindo ? (
        <span className="text-xs font-semibold text-mint">{tr("Corrigindo")}</span>
      ) : (
        <Link
          to="/pelada/$id/times"
          params={{ id }}
          replace
          className="flex items-center gap-1 text-xs font-semibold text-mint"
        >
          <Users className="size-4" /> {tr("Editar times")}
        </Link>
      )}
    </header>
  );

  // ───────────── Entre um jogo e outro ─────────────
  if (!atual) {
    const sugestao = sugerirProximo(estado, numTimes);
    const confronto = proximo ?? sugestao;
    const fila = filaDeEspera(estado, numTimes, confronto);
    const tabela = tabelaDosTimes(encerrados.map(jogoFinal));
    const artilharia = saldoDosJogadores(estado, "por_jogo")
      .filter((l) => l.gols > 0)
      .sort((a, b) => b.gols - a.gols);
    const ultimo = encerrados.at(-1);

    return (
      <div className="app-shell flex min-h-dvh flex-col">
        {cabecalho}
        <div className="space-y-4 p-4">
          {corrigindo ? (
            <section className="space-y-1 rounded-2xl bg-mint-soft p-4">
              <h2 className="text-sm font-bold text-primary">{tr("Corrigindo a pelada")}</h2>
              <p className="text-xs text-primary">
                {tr(
                  "Toque no lápis de um jogo pra trocar jogador de time, colocar quem faltou, ou acertar e adicionar gols, assistências, defesas e cartões. No fim, toque em “Salvar correção”.",
                )}
              </p>
            </section>
          ) : (
            <section className="space-y-3 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
              <h2 className="text-sm font-bold text-foreground">
                {encerrados.length === 0
                  ? tr("Primeiro jogo")
                  : tr("Jogo {{encerrados}}", { encerrados: encerrados.length + 1 })}
              </h2>
              {numTimes > 2 ? (
                ([0, 1] as const).map((lado) => (
                  <div key={lado}>
                    <p className="mb-1 text-[11px] font-semibold text-muted-foreground uppercase">
                      {lado === 0 ? tr("De um lado") : tr("Do outro")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from({ length: numTimes }, (_, t) => {
                        const cor = corTime(t);
                        const ativo = confronto[lado] === t;
                        return (
                          <button
                            key={t}
                            type="button"
                            aria-pressed={ativo}
                            disabled={confronto[lado === 0 ? 1 : 0] === t}
                            onClick={() =>
                              setProximo(lado === 0 ? [t, confronto[1]] : [confronto[0], t])
                            }
                            className={cn(
                              "rounded-full border-2 px-3 py-1.5 text-xs font-bold disabled:opacity-30",
                              cor.borda,
                              ativo ? cn(cor.solido, cor.sobre) : cn(cor.fundo, cor.texto),
                            )}
                          >
                            {nomeTime(t)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-center text-lg font-extrabold text-foreground">
                  <span className={corTime(confronto[0]).texto}>{nomeTime(confronto[0])}</span>
                  <span className="mx-2 text-muted-foreground">×</span>
                  <span className={corTime(confronto[1]).texto}>{nomeTime(confronto[1])}</span>
                </p>
              )}
              {fila.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {tr("Na espera: {{nomeTime}}", { nomeTime: fila.map(nomeTime).join(", ") })}
                </p>
              )}
              {coringas.length > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-secondary/60 px-3 py-2">
                  <p className="min-w-0 flex-1 text-xs text-foreground">
                    🧤 <span className="font-bold">{nomeJogador(coringas[0]!)}</span>{" "}
                    {tr("pega pro {{confronto}}", { confronto: nomeTime(confronto[0]) })}
                    {coringas[1] && (
                      <>
                        {" "}
                        · <span className="font-bold">{nomeJogador(coringas[1])}</span>{" "}
                        {tr("pro {{confronto}}", { confronto: nomeTime(confronto[1]) })}
                      </>
                    )}
                  </p>
                  {coringas.length >= 2 && (
                    <button
                      type="button"
                      aria-label={tr("Trocar os goleiros de gol")}
                      onClick={trocarGoleirosDeGol}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-card px-2 py-1 text-[11px] font-bold text-primary"
                    >
                      <ArrowLeftRight className="size-3.5" /> {tr("Trocar")}
                    </button>
                  )}
                </div>
              )}
              <Button className="w-full" onClick={() => iniciarJogo(confronto)}>
                <Play className="mr-2 size-4" /> {tr("Começar jogo")}
              </Button>
            </section>
          )}

          {ultimo && (
            <section className="space-y-2 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">{tr("Jogos de hoje")}</h2>
                {!corrigindo && (
                  <button
                    type="button"
                    onClick={reabrirUltimo}
                    className="flex items-center gap-1 text-xs font-semibold text-muted-foreground"
                  >
                    <RotateCcw className="size-3.5" /> {tr("Reabrir o último")}
                  </button>
                )}
              </div>
              <ul className="divide-y divide-border">
                {encerrados.map((j, i) => {
                  const [a, b] = placarDoJogo(j);
                  const penaltis = placarDosPenaltis(j);
                  return (
                    <li key={j.id} className="flex items-center gap-2 py-2 text-sm">
                      <span className="w-5 text-xs font-bold text-muted-foreground">{i + 1}</span>
                      <span
                        className={cn(
                          "flex-1 truncate text-right font-semibold",
                          corTime(j.times[0]).texto,
                        )}
                      >
                        {nomeTime(j.times[0])}
                      </span>
                      <span className="font-extrabold tabular-nums">{`${a} × ${b}`}</span>
                      <span
                        className={cn("flex-1 truncate font-semibold", corTime(j.times[1]).texto)}
                      >
                        {nomeTime(j.times[1])}
                      </span>
                      <span className="w-16 truncate text-right text-[10px] font-bold text-muted-foreground">
                        {penaltis
                          ? tr("{{penaltis}} × {{penaltis2}} pên.", {
                              penaltis: penaltis[0],
                              penaltis2: penaltis[1],
                            })
                          : j.vencedor === null
                            ? tr("empate")
                            : a === b
                              ? tr("desempate")
                              : ""}
                      </span>
                      <button
                        type="button"
                        aria-label={tr("Editar o jogo {{i}}", { i: i + 1 })}
                        onClick={() => setFolha({ tipo: "editar-jogo", jogoId: j.id })}
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {tabela.length > 2 && (
            <TabelaTimes tabela={tabela} nomeTime={nomeTime} cores={pelada.cores_times} />
          )}

          {artilharia.length > 0 && (
            <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
              <h2 className="mb-1 text-sm font-bold text-foreground">{tr("Artilharia do dia")}</h2>
              <ul className="divide-y divide-border">
                {artilharia.map((l, i) => (
                  <li key={l.memberId} className="flex items-center gap-2 py-2 text-sm">
                    <span className="w-5 text-xs font-bold text-muted-foreground">{i + 1}</span>
                    <span className="flex-1 truncate font-semibold">{nomeJogador(l.memberId)}</span>
                    <span className="text-lg font-extrabold tabular-nums">{l.gols}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {!corrigindo && estado.jogos.length > 0 && (
          <button
            type="button"
            onClick={() => setFolha({ tipo: "zerar" })}
            className="mx-auto mb-4 flex items-center gap-1.5 py-2 text-xs font-semibold text-muted-foreground"
          >
            <Trash2 className="size-3.5" /> {tr("Recomeçar do zero")}
          </button>
        )}

        {encerrados.length > 0 && (
          <div className="sticky bottom-0 mt-auto border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]">
            {!jaComecou && !corrigindo && (
              <p className="mb-2 text-center text-xs text-muted-foreground">
                {tr("Dá pra finalizar a partir do horário da pelada ({{valor}}).", {
                  valor: pelada.horario.slice(0, 5),
                })}
              </p>
            )}
            <Button
              variant={corrigindo ? "default" : "outline"}
              className="w-full"
              disabled={!jaComecou}
              onClick={() => setFolha({ tipo: "finalizar" })}
            >
              <Flag className="mr-2 size-4" />{" "}
              {corrigindo ? tr("Salvar correção") : tr("Finalizar pelada")}
            </Button>
          </div>
        )}

        {folha?.tipo === "editar-jogo" &&
          (() => {
            const jogo = estado.jogos.find((j) => j.id === folha.jogoId);
            if (!jogo) return null;
            return (
              <Folha
                titulo={tr("Editar o jogo {{jogo}}", { jogo: estado.jogos.indexOf(jogo) + 1 })}
                onFechar={() => setFolha(null)}
              >
                <EditorDeJogo
                  jogo={jogo}
                  matchId={id}
                  crewId={pelada.crew_id}
                  elenco={elenco}
                  nomeTime={nomeTime}
                  corTime={corTime}
                  nomeJogador={nomeJogador}
                  onMudar={(fn) => mudarJogo(jogo.id, fn)}
                  onIncluirNoElenco={incluirNoElenco}
                  onPronto={() => setFolha(null)}
                />
              </Folha>
            );
          })()}

        {folha?.tipo === "zerar" && (
          <Folha titulo={tr("Recomeçar do zero?")} onFechar={() => setFolha(null)}>
            <p className="text-sm text-muted-foreground">
              {tr("Apaga")}{" "}
              {estado.jogos.length === 1
                ? tr("o jogo")
                : tr("os {{jogos}} jogos", { jogos: estado.jogos.length })}{" "}
              {tr(
                "de hoje, com gols, assistências e cartões. Times, nomes e cores continuam. Como a pelada não foi finalizada, nada disso chegou na tabela da turma.",
              )}
            </p>
            <Button variant="destructive" className="w-full" onClick={() => void recomecarDoZero()}>
              {tr("Apagar e recomeçar")}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setFolha(null)}>
              {tr("Cancelar")}
            </Button>
          </Folha>
        )}

        {folha?.tipo === "finalizar" && (
          <Folha
            titulo={corrigindo ? tr("Salvar a correção?") : tr("Finalizar a pelada?")}
            onFechar={() => setFolha(null)}
          >
            <p className="text-sm text-muted-foreground">
              {corrigindo
                ? tr(
                    "Os números da pelada, do ranking da turma e dos jogadores passam a ser os corrigidos. A janela de avaliação e o MVP não mudam.",
                  )
                : tr(
                    "Salva {{encerrados}} {{jogo}} nas estatísticas da turma e abre as avaliações por 2h.",
                    {
                      encerrados: encerrados.length,
                      jogo: encerrados.length === 1 ? tr("jogo") : tr("jogos"),
                    },
                  )}
            </p>
            <Button className="w-full" disabled={salvando} onClick={finalizarPelada}>
              {salvando
                ? tr("Salvando…")
                : corrigindo
                  ? tr("Salvar correção")
                  : tr("Finalizar e ver o resumo")}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setFolha(null)}>
              {corrigindo ? tr("Continuar corrigindo") : tr("Ainda tem jogo")}
            </Button>
          </Folha>
        )}
      </div>
    );
  }

  const folhaReforco = folha?.tipo === "reforco" && (
    <Folha
      titulo={tr("Quem entrou no {{times}}?", { times: nomeTime(atual.times[folha.lado]) })}
      onFechar={() => setFolha(null)}
    >
      <EntradaDeJogador
        matchId={id}
        crewId={pelada.crew_id}
        time={atual.times[folha.lado]}
        elenco={elenco}
        ocupados={[...atual.lados[0], ...atual.lados[1]]}
        nomeTime={nomeTime}
        onEntrou={(linha) => {
          incluirNoElenco(linha);
          reforcar(folha.lado, linha.memberId);
        }}
      />
    </Folha>
  );

  // ───────────── Disputa de pênaltis ─────────────
  if (atual.penaltis) {
    const [jogoA, jogoB] = placarDoJogo(atual);
    const [penA, penB] = placarDosPenaltis(atual) ?? [0, 0];
    const disputa = atual.penaltis;
    return (
      <div className="app-shell flex min-h-dvh flex-col">
        {cabecalho}
        <div className="space-y-4 p-4">
          <section className="space-y-3 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground uppercase">
                {tr("Jogo {{jogos}} · Pênaltis", { jogos: estado.jogos.length })}
              </span>
              {/* o placar do jogo fica pequeno, só de referência */}
              <span className="truncate text-[11px] font-semibold text-muted-foreground">
                {tr("Tempo normal: {{times}} {{jogoA}} × {{jogoB}} {{times2}}", {
                  times: nomeTime(atual.times[0]),
                  jogoA,
                  jogoB,
                  times2: nomeTime(atual.times[1]),
                })}
              </span>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
              {([0, 1] as const).map((lado) => (
                <div
                  key={lado}
                  className={cn(corTime(atual.times[lado]).texto, lado === 1 && "order-3")}
                >
                  <p className="truncate text-sm font-extrabold uppercase">
                    {nomeTime(atual.times[lado])}
                  </p>
                  <p className="text-7xl leading-none font-black tabular-nums">
                    {lado === 0 ? penA : penB}
                  </p>
                </div>
              ))}
              <span className="order-2 text-3xl font-bold text-muted-foreground">×</span>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-secondary/60 px-3 py-2.5">
              <span className="text-sm font-semibold text-foreground">
                {tr("Contar esses gols na artilharia")}
              </span>
              <Switch
                checked={disputa.contaNaArtilharia}
                onCheckedChange={contarPenaltisNaArtilharia}
              />
            </label>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={cancelarPenaltis}>
                {tr("Voltar pro jogo")}
              </Button>
              <Button className="flex-[2]" onClick={() => setFolha({ tipo: "fim-dos-penaltis" })}>
                {tr("Encerrar pênaltis")}
              </Button>
            </div>
          </section>

          <section>
            <p className="mb-2 text-xs text-muted-foreground">
              {tr(
                "Toque em quem bateu e fez. Não tem número certo de cobranças: encerra quando quiser.",
              )}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {([0, 1] as const).map((lado) => {
                const cor = corTime(atual.times[lado]);
                return (
                  <div key={lado} className="min-w-0 space-y-2">
                    <p
                      className={cn(
                        "truncate border-b-4 pb-1 text-sm font-extrabold uppercase",
                        cor.texto,
                        cor.borda,
                      )}
                    >
                      {nomeTime(atual.times[lado])}
                    </p>
                    {atual.lados[lado].map((memberId) => {
                      const feitos = disputa.gols.filter(
                        (g) => g.lado === lado && g.memberId === memberId,
                      ).length;
                      return (
                        <button
                          key={memberId}
                          type="button"
                          onClick={() => marcarPenalti(lado, memberId)}
                          className={cn(
                            "flex min-h-14 w-full items-center justify-between gap-1 rounded-xl border-2 px-3 py-3 text-left font-semibold text-foreground active:scale-[0.97]",
                            cor.fundo,
                            cor.borda,
                          )}
                        >
                          <span className="min-w-0 break-words">{nomeJogador(memberId)}</span>
                          {feitos > 0 && (
                            <span
                              className={cn(
                                "min-w-7 shrink-0 rounded-full px-1.5 text-center text-lg font-black tabular-nums",
                                cor.solido,
                                cor.sobre,
                              )}
                            >
                              {feitos}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => marcarPenalti(lado, null)}
                      className={cn(
                        "w-full rounded-xl border border-dashed py-2.5 text-xs font-bold",
                        cor.borda,
                        cor.texto,
                      )}
                    >
                      {tr("+ Pênalti sem autor")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFolha({ tipo: "reforco", lado })}
                      className="w-full rounded-xl border border-border py-2 text-xs font-semibold text-muted-foreground"
                    >
                      {tr("+ Entrou alguém")}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {disputa.gols.length > 0 && (
            <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
              <h2 className="mb-1 text-sm font-bold text-foreground">
                {tr("Pênaltis convertidos")}
              </h2>
              <ul className="divide-y divide-border">
                {[...disputa.gols].reverse().map((g, i) => (
                  <li key={g.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="w-6 text-xs font-bold text-muted-foreground tabular-nums">
                      {disputa.gols.length - i}
                    </span>
                    <span
                      className={cn(
                        "size-2.5 shrink-0 rounded-full",
                        corTime(atual.times[g.lado]).solido,
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {nomeJogador(g.memberId)}
                    </span>
                    <button
                      type="button"
                      onClick={() => apagarPenalti(g.id)}
                      className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                    >
                      {tr("Apagar")}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {folha?.tipo === "fim-dos-penaltis" && (
          <Folha
            titulo={tr("Pênaltis: {{times}} {{penA}} × {{penB}} {{times2}}", {
              times: nomeTime(atual.times[0]),
              penA,
              penB,
              times2: nomeTime(atual.times[1]),
            })}
            onFechar={() => setFolha(null)}
          >
            {penA === penB ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {tr(
                    "A disputa está empatada. Dá pra continuar batendo, ou decidir aqui quem levou.",
                  )}
                </p>
                <Button className="w-full" onClick={() => setFolha(null)}>
                  {tr("Continuar batendo")}
                </Button>
                {([0, 1] as const).map((lado) => (
                  <Button
                    key={lado}
                    variant="outline"
                    className="w-full"
                    onClick={() => encerrarJogo(lado)}
                  >
                    {tr("{{times}} venceu", { times: nomeTime(atual.times[lado]) })}
                  </Button>
                ))}
                <Button variant="outline" className="w-full" onClick={() => encerrarJogo(null)}>
                  {tr("Ficou no empate")}
                </Button>
              </>
            ) : (
              <>
                <Button className="w-full" onClick={() => encerrarJogo(penA > penB ? 0 : 1)}>
                  {tr("Encerrar · {{times}} venceu nos pênaltis", {
                    times: nomeTime(atual.times[penA > penB ? 0 : 1]),
                  })}
                </Button>
                <Button variant="ghost" className="w-full" onClick={() => setFolha(null)}>
                  {tr("Ainda tem cobrança")}
                </Button>
              </>
            )}
          </Folha>
        )}

        {folhaReforco}
      </div>
    );
  }

  // ───────────── Bola rolando ─────────────
  const ms = decorridoMs(atual, agora);
  const estourou = ms >= limiteMs;
  const [golsA, golsB] = placarDoJogo(atual);
  const ultimoTempo = atual.tempo >= pelada.tempos;
  const lances = atual.lances ?? [];
  // o gol que acabou de sair, se ainda existe e ninguém marcou a assistência dele
  const golDaFaixa =
    golRecente && !lances.some((l) => l.golId === golRecente.golId)
      ? atual.gols.find((g) => g.id === golRecente.golId && g.memberId)
      : undefined;
  // gols e lances numa lista só, do mais novo pro mais antigo
  const historico = [...atual.gols.map((g) => ({ ...g, tipo: "gol" as const })), ...lances].sort(
    (a, b) => b.tempo - a.tempo || b.minuto - a.minuto,
  );
  const golEmEdicao =
    folha?.tipo === "autor" ? atual.gols.find((g) => g.id === folha.golId) : undefined;

  return (
    <div
      className={cn("app-shell flex min-h-dvh flex-col", alarme ? "pb-28" : golDaFaixa && "pb-44")}
    >
      {cabecalho}
      <div className="space-y-4 p-4">
        <section className="space-y-3 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground uppercase">
              {tr("Jogo {{jogos}} · {{tempo}}º tempo", {
                jogos: estado.jogos.length,
                tempo: atual.tempo,
              })}
            </span>
            <span className="text-[11px] font-semibold text-muted-foreground uppercase">
              {tr("{{minutos_tempo}} min", { minutos_tempo: pelada.minutos_tempo })}
              {pelada.gols_limite
                ? tr(" ou {{gols_limite}} gols", { gols_limite: pelada.gols_limite })
                : ""}
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
            {([0, 1] as const).map((lado) => (
              <div
                key={lado}
                className={cn(corTime(atual.times[lado]).texto, lado === 1 && "order-3")}
              >
                <p className="truncate text-sm font-extrabold uppercase">
                  {nomeTime(atual.times[lado])}
                </p>
                <p className="text-7xl leading-none font-black tabular-nums">
                  {lado === 0 ? golsA : golsB}
                </p>
              </div>
            ))}
            <span className="order-2 text-3xl font-bold text-muted-foreground">×</span>
          </div>

          <div data-tour="placar-relogio" className="grid grid-cols-[1fr_auto] gap-2">
            <div
              className={cn(
                "flex flex-col items-center justify-center rounded-2xl py-2",
                estourou ? "bg-destructive/10" : "bg-secondary/60",
              )}
            >
              <span className="text-5xl leading-none font-extrabold tabular-nums">
                {formatarRelogio(Math.min(ms, limiteMs))}
              </span>
              {estourou && (
                <span className="text-lg font-bold text-destructive tabular-nums">
                  +{formatarRelogio(ms - limiteMs)}
                </span>
              )}
              <span className="mt-1 text-[11px] font-semibold text-muted-foreground uppercase">
                {rodando
                  ? estourou
                    ? tr("Acréscimo")
                    : tr("Rolando")
                  : ms > 0
                    ? tr("Pausado")
                    : tr("Pronto")}
              </span>
            </div>
            <div className="flex w-36 flex-col gap-2">
              <Button className="flex-1" onClick={alternarRelogio}>
                {rodando ? (
                  <>
                    <Pause className="mr-1 size-4" /> {tr("Pausar")}
                  </>
                ) : (
                  <>
                    <Play className="mr-1 size-4" />{" "}
                    {ms > 0 ? tr("Continuar") : tr("Iniciar {{tempo}}º T", { tempo: atual.tempo })}
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                data-tour="placar-encerrar"
                onClick={() => (ultimoTempo ? setFolha({ tipo: "encerrar" }) : proximoTempo())}
              >
                {ultimoTempo
                  ? tr("Encerrar jogo")
                  : tr("Ir p/ {{tempo}}º T", { tempo: atual.tempo + 1 })}
              </Button>
            </div>
          </div>
        </section>

        <TourDoPlacar />
        <section data-tour="placar-jogadores">
          <p className="mb-2 text-xs text-muted-foreground">
            {tr("Toque no nome de quem fez o gol. O + marca assistência, defesa épica e cartão.")}
          </p>
          <div className="grid grid-cols-2 gap-3">
            {([0, 1] as const).map((lado) => {
              const cor = corTime(atual.times[lado]);
              return (
                <div key={lado} className="min-w-0 space-y-2">
                  <p
                    className={cn(
                      "truncate border-b-4 pb-1 text-sm font-extrabold uppercase",
                      cor.texto,
                      cor.borda,
                    )}
                  >
                    {nomeTime(atual.times[lado])}
                  </p>
                  <BotaoGoleiro
                    nome={atual.goleiros?.[lado] ? nomeJogador(atual.goleiros[lado]) : null}
                    onClick={() => setFolha({ tipo: "goleiro", lado })}
                  />
                  {atual.lados[lado].map((memberId) => {
                    const gols = atual.gols.filter(
                      (g) => g.lado === lado && g.memberId === memberId,
                    ).length;
                    const dele = lances.filter((l) => l.memberId === memberId);
                    return (
                      <div
                        key={memberId}
                        className={cn(
                          "flex min-h-14 w-full items-stretch rounded-xl border-2 font-semibold text-foreground",
                          cor.fundo,
                          cor.borda,
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => marcarGol(lado, memberId)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-1 py-2.5 pr-1 pl-3 text-left active:scale-[0.97]"
                        >
                          <span className="min-w-0">
                            <span className="block break-words">{nomeJogador(memberId)}</span>
                            <SelosDeLance lances={dele} />
                          </span>
                          {gols > 0 && (
                            <span
                              className={cn(
                                "min-w-7 shrink-0 rounded-full px-1.5 text-center text-lg font-black tabular-nums",
                                cor.solido,
                                cor.sobre,
                              )}
                            >
                              {gols}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={tr("Outro lance de {{memberId}}", {
                            memberId: nomeJogador(memberId),
                          })}
                          onClick={() => setFolha({ tipo: "lance", lado, memberId })}
                          className={cn(
                            "flex w-10 shrink-0 items-center justify-center rounded-r-[10px] border-l-2 active:opacity-60",
                            cor.borda,
                            cor.texto,
                          )}
                        >
                          <Plus className="size-5" />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => marcarGol(lado, null)}
                    className={cn(
                      "w-full rounded-xl border border-dashed py-2.5 text-xs font-bold",
                      cor.borda,
                      cor.texto,
                    )}
                  >
                    {tr("+ Gol sem autor / contra")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFolha({ tipo: "reforco", lado })}
                    className="w-full rounded-xl border border-border py-2 text-xs font-semibold text-muted-foreground"
                  >
                    {tr("+ Entrou alguém")}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {historico.length > 0 && (
          <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
            <h2 className="mb-1 text-sm font-bold text-foreground">{tr("Lances")}</h2>
            <ul className="divide-y divide-border">
              {historico.map((g) => (
                <li key={g.id} className="flex items-center gap-2 py-2 text-sm">
                  <span className="w-10 font-extrabold tabular-nums">
                    {g.minuto}'
                    <span className="block text-[10px] font-medium text-muted-foreground">
                      {tr("{{tempo}}º T", { tempo: g.tempo })}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "size-2.5 shrink-0 rounded-full",
                      corTime(atual.times[g.lado]).solido,
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{nomeJogador(g.memberId)}</span>
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      {g.tipo !== "gol" && (
                        <span className={cn("size-2 rounded-sm", COR_DO_LANCE[g.tipo])} />
                      )}
                      {g.tipo === "gol" ? tr("Gol") : tr(NOME_DO_LANCE[g.tipo])}
                    </span>
                  </span>
                  {g.tipo === "gol" && (
                    <button
                      type="button"
                      onClick={() => setFolha({ tipo: "autor", golId: g.id })}
                      className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                    >
                      {tr("Trocar")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => (g.tipo === "gol" ? apagarGol(g.id) : apagarLance(g.id))}
                    className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                  >
                    {tr("Apagar")}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* de quem foi a assistência do gol que acabou de sair; dá pra ignorar */}
      {golDaFaixa && !alarme && !folha && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center p-3 pb-[max(var(--sa-bottom),0.75rem)]">
          <div className="w-full max-w-[456px] space-y-2 rounded-2xl bg-primary p-3 shadow-[var(--shadow-float)]">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-bold text-primary-foreground">
                {tr("Assistência no gol de {{memberId}}?", {
                  memberId: nomeJogador(golDaFaixa.memberId),
                })}
              </p>
              <button
                type="button"
                aria-label={tr("Sem assistência")}
                onClick={() => setGolRecente(null)}
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-foreground/15 text-primary-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex max-h-24 flex-wrap gap-1.5 overflow-auto">
              {atual.lados[golDaFaixa.lado]
                .filter((m) => m !== golDaFaixa.memberId)
                .map((memberId) => (
                  <button
                    key={memberId}
                    type="button"
                    onClick={() =>
                      marcarLance("assistencia", golDaFaixa.lado, memberId, golDaFaixa.id)
                    }
                    className="rounded-full bg-primary-foreground px-3 py-1.5 text-xs font-bold text-primary active:opacity-70"
                  >
                    {nomeJogador(memberId)}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {alarme && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center p-4 pb-[max(var(--sa-bottom),1rem)]">
          <button
            type="button"
            onClick={silenciar}
            className="w-full max-w-[448px] animate-pulse rounded-2xl bg-destructive py-6 text-xl font-black text-destructive-foreground uppercase shadow-[var(--shadow-float)]"
          >
            {tr("Fim do {{tempo}}º tempo · Parar alarme", { tempo: atual.tempo })}
          </button>
        </div>
      )}

      {folha?.tipo === "encerrar" && (
        <Folha
          titulo={`${nomeTime(atual.times[0])} ${golsA} × ${golsB} ${nomeTime(atual.times[1])}`}
          onFechar={() => setFolha(null)}
        >
          {golsA === golsB ? (
            <>
              <p className="text-sm text-muted-foreground">
                {tr("Terminou empatado. Quem levou?")}
              </p>
              {([0, 1] as const).map((lado) => (
                <Button key={lado} className="w-full" onClick={() => encerrarJogo(lado)}>
                  {tr("{{times}} venceu", { times: nomeTime(atual.times[lado]) })}
                </Button>
              ))}
              <Button variant="secondary" className="w-full" onClick={irProsPenaltis}>
                {tr("Ir pros pênaltis")}
              </Button>
              <Button variant="outline" className="w-full" onClick={() => encerrarJogo(null)}>
                {tr("Ficou no empate")}
              </Button>
            </>
          ) : (
            <Button className="w-full" onClick={() => encerrarJogo(golsA > golsB ? 0 : 1)}>
              {tr("Encerrar jogo · {{times}} venceu", {
                times: nomeTime(atual.times[golsA > golsB ? 0 : 1]),
              })}
            </Button>
          )}
          <Button variant="ghost" className="w-full" onClick={() => setFolha(null)}>
            {tr("Voltar pro jogo")}
          </Button>
        </Folha>
      )}

      {golEmEdicao && (
        <Folha
          titulo={tr("Quem fez o gol dos {{minuto}}'?", { minuto: golEmEdicao.minuto })}
          onFechar={() => setFolha(null)}
        >
          <div className="grid grid-cols-2 gap-3">
            {([0, 1] as const).map((lado) => {
              const cor = corTime(atual.times[lado]);
              return (
                <div key={lado} className="min-w-0 space-y-1.5">
                  <p className={cn("truncate text-xs font-extrabold uppercase", cor.texto)}>
                    {nomeTime(atual.times[lado])}
                  </p>
                  {atual.lados[lado].map((memberId) => (
                    <button
                      key={memberId}
                      type="button"
                      onClick={() => trocarAutor(golEmEdicao.id, lado, memberId)}
                      className={cn(
                        "w-full rounded-xl border-2 px-3 py-2.5 text-left text-sm font-semibold",
                        cor.borda,
                        golEmEdicao.lado === lado && golEmEdicao.memberId === memberId
                          ? cn(cor.solido, cor.sobre)
                          : cn(cor.fundo, "text-foreground"),
                      )}
                    >
                      {nomeJogador(memberId)}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => trocarAutor(golEmEdicao.id, lado, null)}
                    className={cn(
                      "w-full rounded-xl border border-dashed py-2 text-xs font-bold",
                      cor.borda,
                      cor.texto,
                    )}
                  >
                    {tr("Sem autor / contra")}
                  </button>
                </div>
              );
            })}
          </div>
        </Folha>
      )}

      {folha?.tipo === "lance" && folha.trocando && (
        <Folha
          titulo={tr("{{memberId}} pro {{times}}", {
            memberId: nomeJogador(folha.memberId),
            times: nomeTime(atual.times[folha.lado === 0 ? 1 : 0]),
          })}
          onFechar={() => setFolha(null)}
        >
          <p className="text-sm text-muted-foreground">
            {tr(
              "Os gols que ele já fez continuam valendo pro time em que saíram: o placar não muda.",
            )}
          </p>
          <Button
            className="w-full"
            onClick={() => void passarProOutroLado(folha.memberId, folha.lado, false)}
          >
            {tr("Só neste jogo")}
          </Button>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => void passarProOutroLado(folha.memberId, folha.lado, true)}
          >
            {tr("Daqui pra frente")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {tr("“Daqui pra frente” também muda o time dele nos próximos jogos de hoje.")}
          </p>
        </Folha>
      )}

      {folha?.tipo === "lance" && !folha.trocando && (
        <Folha titulo={nomeJogador(folha.memberId)} onFechar={() => setFolha(null)}>
          <button
            type="button"
            onClick={() => setFolha({ ...folha, trocando: true })}
            className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border-2 border-border bg-background px-3 text-left text-sm font-bold text-foreground active:scale-[0.97]"
          >
            <ArrowLeftRight className="size-5 shrink-0 text-muted-foreground" />
            {tr("Passar pro {{times}}", { times: nomeTime(atual.times[folha.lado === 0 ? 1 : 0]) })}
          </button>
          <p className="text-sm text-muted-foreground">
            {tr("Ou marque um lance. Gol é só tocar no nome dele, direto na lista.")}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {TIPOS_DE_LANCE.map((tipo) => (
              <button
                key={tipo}
                type="button"
                onClick={() => marcarLance(tipo, folha.lado, folha.memberId)}
                className={cn(
                  "flex min-h-14 items-center gap-2.5 rounded-xl border-2 border-border bg-background px-3 text-left text-sm font-bold text-foreground active:scale-[0.97]",
                  // as duas jogadas em cima, os três cartões embaixo
                  tipo === "vermelho" && "col-span-2",
                )}
              >
                <span className={cn("size-5 shrink-0 rounded", COR_DO_LANCE[tipo])} />
                {tr(NOME_DO_LANCE[tipo])}
              </button>
            ))}
          </div>
        </Folha>
      )}

      {folha?.tipo === "goleiro" && (
        <Folha
          titulo={tr("Goleiro do {{times}}", { times: nomeTime(atual.times[folha.lado]) })}
          onFechar={() => setFolha(null)}
        >
          <EscolhaDeGoleiro
            jogadores={atual.lados[folha.lado]}
            atual={atual.goleiros?.[folha.lado] ?? null}
            cor={corTime(atual.times[folha.lado])}
            nomeJogador={nomeJogador}
            onEscolher={(memberId) => {
              const lado = folha.lado;
              mudarAtual((j) => comGoleiro(j, lado, memberId));
              setFolha(null);
            }}
          />
        </Folha>
      )}

      {folhaReforco}
    </div>
  );
}

/** "🧤 Goleiro: Fulano" embaixo do nome do time; tocar troca o goleiro. */
function BotaoGoleiro({ nome, onClick }: { nome: string | null; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-1 truncate rounded-lg border border-dashed border-border px-2 py-1 text-left text-[11px] font-semibold text-muted-foreground"
    >
      <span aria-hidden>🧤</span>
      <span className="truncate">
        {nome ? tr("Goleiro: {{nome}}", { nome }) : tr("Goleiro: revezamento")}
      </span>
    </button>
  );
}

/** Quem ficou no gol (os gols sofridos contam pra ele). Revezamento não conta pra ninguém. */
function EscolhaDeGoleiro({
  jogadores,
  atual,
  cor,
  nomeJogador,
  onEscolher,
}: {
  jogadores: string[];
  atual: string | null;
  cor: CorDeTime;
  nomeJogador: (memberId: string | null) => string;
  onEscolher: (memberId: string | null) => void;
}) {
  const botao = (memberId: string | null) => (
    <button
      key={memberId ?? "revezamento"}
      type="button"
      onClick={() => onEscolher(memberId)}
      className={cn(
        "w-full rounded-xl border-2 px-3 py-2.5 text-left text-sm font-semibold",
        cor.borda,
        atual === memberId ? cn(cor.solido, cor.sobre) : cn(cor.fundo, "text-foreground"),
      )}
    >
      {memberId ? nomeJogador(memberId) : tr("Revezamento")}
    </button>
  );
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {tr(
          "Os gols que o time levar contam na média de quem ficou no gol. Se revezaram, não conta pra ninguém.",
        )}
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {jogadores.map(botao)}
        {botao(null)}
      </div>
    </>
  );
}

/** Selos dos lances de um jogador (A2 = duas assistências), iguais no jogo ao vivo e na correção. */
function SelosDeLance({ lances }: { lances: { tipo: TipoDeLance }[] }) {
  if (lances.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1">
      {TIPOS_DE_LANCE.map((tipo) => {
        const vezes = lances.filter((l) => l.tipo === tipo).length;
        return vezes > 0 ? (
          <span
            key={tipo}
            title={tr(NOME_DO_LANCE[tipo])}
            className={cn(
              "rounded px-1 text-[10px] leading-4 font-black text-white",
              COR_DO_LANCE[tipo],
              tipo === "amarelo" && "text-black",
            )}
          >
            {tipo === "assistencia" ? "A" : tipo === "defesa" ? "D" : ""}
            {vezes > 1 || tipo === "assistencia" || tipo === "defesa" ? vezes : " "}
          </span>
        ) : null;
      })}
    </span>
  );
}

type ModoDoEditor =
  | { tipo: "adicionar"; lado: Lado }
  | { tipo: "goleiro"; lado: Lado }
  | { tipo: "jogador"; lado: Lado; memberId: string }
  | { tipo: "novo-gol"; lado: Lado }
  | { tipo: "autor"; golId: string }
  | { tipo: "assistencia"; golId: string; novo: boolean }
  | { tipo: "qual-gol"; lado: Lado; memberId: string };

/**
 * Mexe num jogo que já acabou. Igual ao jogo ao vivo: toca no jogador pra marcar gol (e já
 * pergunta da assistência), assistência, defesa ou cartão. Também passa alguém pro outro lado,
 * tira do jogo, coloca quem faltou, troca o autor ou a assistência de um gol e apaga lances.
 */
function EditorDeJogo({
  jogo,
  matchId,
  crewId,
  elenco,
  nomeTime,
  corTime,
  nomeJogador,
  onMudar,
  onIncluirNoElenco,
  onPronto,
}: {
  jogo: Jogo;
  matchId: string;
  crewId: string | null;
  elenco: LinhaElenco[];
  nomeTime: (time: number) => string;
  corTime: (time: number) => CorDeTime;
  nomeJogador: (memberId: string | null) => string;
  onMudar: (fn: (jogo: Jogo) => Jogo) => void;
  onIncluirNoElenco: (linha: LinhaElenco) => void;
  onPronto: () => void;
}) {
  const [modo, setModo] = useState<ModoDoEditor | null>(null);
  const podeTocar = useRefDeToque();
  const outro = (lado: Lado): Lado => (lado === 0 ? 1 : 0);
  const lances = jogo.lances ?? [];
  const porTempo = (a: { tempo: number; minuto: number }, b: { tempo: number; minuto: number }) =>
    a.tempo - b.tempo || a.minuto - b.minuto;
  const gols = [...jogo.gols].sort(porTempo);
  const assistenciaDoGol = (golId: string) =>
    lances.find((l) => l.tipo === "assistencia" && l.golId === golId);
  // assistência ligada a um gol aparece junto do gol; o resto fica na lista de lances
  const outrosLances = lances
    .filter(
      (l) => !(l.tipo === "assistencia" && l.golId && jogo.gols.some((g) => g.id === l.golId)),
    )
    .sort(porTempo);
  /** autor do próprio time (gol contra ou sem autor não tem assistência) */
  const golComAutorDoTime = (g: { lado: Lado; memberId: string | null }) =>
    !!g.memberId && jogo.lados[g.lado].includes(g.memberId);

  const voltar = (
    <Button variant="outline" className="w-full" onClick={() => setModo(null)}>
      {tr("Voltar")}
    </Button>
  );

  /** Marca o gol e já pergunta da assistência, igual ao jogo ao vivo. */
  function novoGol(lado: Lado, memberId: string | null) {
    if (!podeTocar()) return;
    const golId = crypto.randomUUID();
    onMudar((j) => ({
      ...j,
      gols: [...j.gols, { id: golId, lado, memberId, tempo: j.tempo, minuto: 0 }],
    }));
    const temCompanheiro =
      golComAutorDoTime({ lado, memberId }) && jogo.lados[lado].some((m) => m !== memberId);
    setModo(temCompanheiro ? { tipo: "assistencia", golId, novo: true } : null);
  }

  /** Coloca, troca ou tira (null) a assistência de um gol. */
  function definirAssistencia(golId: string, memberId: string | null) {
    onMudar((j) => {
      const gol = j.gols.find((g) => g.id === golId);
      const semEla = (j.lances ?? []).filter(
        (l) => !(l.tipo === "assistencia" && l.golId === golId),
      );
      if (!gol || !memberId) return { ...j, lances: semEla };
      return {
        ...j,
        lances: [
          ...semEla,
          {
            id: crypto.randomUUID(),
            tipo: "assistencia",
            lado: gol.lado,
            memberId,
            tempo: gol.tempo,
            minuto: gol.minuto,
            golId,
          },
        ],
      };
    });
    setModo(null);
  }

  function novoLance(tipo: TipoDeLance, lado: Lado, memberId: string) {
    if (!podeTocar()) return;
    onMudar((j) => ({
      ...j,
      lances: [
        ...(j.lances ?? []),
        { id: crypto.randomUUID(), tipo, lado, memberId, tempo: j.tempo, minuto: 0 },
      ],
    }));
    setModo(null);
  }

  function apagarGol(golId: string) {
    onMudar((j) => ({
      ...j,
      gols: j.gols.filter((g) => g.id !== golId),
      lances: (j.lances ?? []).filter((l) => l.golId !== golId),
    }));
  }

  const botaoDeJogador = (
    memberId: string | null,
    cor: CorDeTime,
    escolhido: boolean,
    onClick: () => void,
    rotulo?: string,
  ) => (
    <button
      key={memberId ?? "ninguem"}
      type="button"
      onClick={onClick}
      className={cn(
        "w-full truncate rounded-xl border-2 px-3 py-2.5 text-left text-sm font-semibold active:scale-[0.97]",
        cor.borda,
        escolhido ? cn(cor.solido, cor.sobre) : cn(cor.fundo, "text-foreground"),
      )}
    >
      {rotulo ?? nomeJogador(memberId)}
    </button>
  );

  if (modo?.tipo === "adicionar") {
    return (
      <>
        <p className="text-sm text-muted-foreground">
          {tr("Quem jogou no {{times}} e não foi marcado?", {
            times: nomeTime(jogo.times[modo.lado]),
          })}
        </p>
        <EntradaDeJogador
          matchId={matchId}
          crewId={crewId}
          time={jogo.times[modo.lado]}
          elenco={elenco}
          ocupados={[...jogo.lados[0], ...jogo.lados[1]]}
          nomeTime={nomeTime}
          onEntrou={(linha) => {
            onIncluirNoElenco(linha);
            onMudar((j) => colocarNoLado(j, linha.memberId, modo.lado));
            setModo(null);
          }}
        />
        {voltar}
      </>
    );
  }

  if (modo?.tipo === "goleiro") {
    const { lado } = modo;
    return (
      <>
        <EscolhaDeGoleiro
          jogadores={jogo.lados[lado]}
          atual={jogo.goleiros?.[lado] ?? null}
          cor={corTime(jogo.times[lado])}
          nomeJogador={nomeJogador}
          onEscolher={(memberId) => {
            onMudar((j) => comGoleiro(j, lado, memberId));
            setModo(null);
          }}
        />
        {voltar}
      </>
    );
  }

  // tudo que dá pra marcar pra um jogador: gol, assistência, defesa, cartão, trocar de time
  if (modo?.tipo === "jogador") {
    const { lado, memberId } = modo;
    const cor = corTime(jogo.times[lado]);
    const semAssistencia = gols.filter(
      (g) => g.lado === lado && g.memberId !== memberId && !assistenciaDoGol(g.id),
    );
    return (
      <>
        <p className="text-sm text-muted-foreground">
          <span className="font-bold text-foreground">{nomeJogador(memberId)}</span> ·{" "}
          <span className={cn("font-bold", cor.texto)}>{nomeTime(jogo.times[lado])}</span>
        </p>
        <button
          type="button"
          onClick={() => novoGol(lado, memberId)}
          className={cn(
            "flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-extrabold active:scale-[0.97]",
            cor.solido,
            cor.sobre,
          )}
        >
          {tr("⚽ Gol")}
        </button>
        <div className="grid grid-cols-2 gap-2">
          {TIPOS_DE_LANCE.map((tipo) => (
            <button
              key={tipo}
              type="button"
              onClick={() =>
                tipo === "assistencia" && semAssistencia.length > 0
                  ? setModo({ tipo: "qual-gol", lado, memberId })
                  : novoLance(tipo, lado, memberId)
              }
              className={cn(
                "flex min-h-12 items-center gap-2.5 rounded-xl border-2 border-border bg-background px-3 text-left text-sm font-bold text-foreground active:scale-[0.97]",
                tipo === "vermelho" && "col-span-2",
              )}
            >
              <span className={cn("size-5 shrink-0 rounded", COR_DO_LANCE[tipo])} />
              {tr(NOME_DO_LANCE[tipo])}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="min-w-0"
            onClick={() => {
              onMudar((j) => colocarNoLado(j, memberId, outro(lado)));
              setModo(null);
            }}
          >
            <ArrowLeftRight className="mr-1.5 size-4 shrink-0" />
            <span className="truncate">
              {tr("Pro {{times}}", { times: nomeTime(jogo.times[outro(lado)]) })}
            </span>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              onMudar((j) => tirarDoJogo(j, memberId));
              setModo(null);
            }}
          >
            <X className="mr-1.5 size-4" /> {tr("Tirar do jogo")}
          </Button>
        </div>
        {voltar}
      </>
    );
  }

  // assistência pelo jogador: liga a um gol do time que ainda não tem assistência
  if (modo?.tipo === "qual-gol") {
    const { lado, memberId } = modo;
    const cor = corTime(jogo.times[lado]);
    const doTime = gols.filter((g) => g.lado === lado);
    return (
      <>
        <p className="text-sm text-muted-foreground">
          {tr("Assistência de")}{" "}
          <span className="font-bold text-foreground">{nomeJogador(memberId)}</span>{" "}
          {tr("em qual gol?")}
        </p>
        <div className="space-y-1.5">
          {doTime.map((g, i) =>
            g.memberId === memberId || assistenciaDoGol(g.id) ? null : (
              <button
                key={g.id}
                type="button"
                onClick={() => definirAssistencia(g.id, memberId)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-left text-sm font-semibold text-foreground active:scale-[0.97]",
                  cor.fundo,
                  cor.borda,
                )}
              >
                <span className="truncate">⚽ {nomeJogador(g.memberId)}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {tr("{{i}}º gol", { i: i + 1 })}
                </span>
              </button>
            ),
          )}
        </div>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => novoLance("assistencia", lado, memberId)}
        >
          {tr("Não lembro o gol")}
        </Button>
        {voltar}
      </>
    );
  }

  if (modo?.tipo === "assistencia") {
    const gol = jogo.gols.find((g) => g.id === modo.golId);
    if (!gol) return voltar;
    const cor = corTime(jogo.times[gol.lado]);
    const atual = assistenciaDoGol(gol.id)?.memberId ?? null;
    const companheiros = jogo.lados[gol.lado].filter((m) => m !== gol.memberId);
    return (
      <>
        {modo.novo && (
          <p className={cn("text-base font-extrabold", cor.texto)}>
            {tr("⚽ Gol de {{memberId}}!", { memberId: nomeJogador(gol.memberId) })}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {tr("Teve assistência no gol de")}{" "}
          <span className="font-bold text-foreground">{nomeJogador(gol.memberId)}</span>?
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {companheiros.map((m) =>
            botaoDeJogador(m, cor, atual === m, () => definirAssistencia(gol.id, m)),
          )}
        </div>
        <Button
          variant={modo.novo ? "default" : "outline"}
          className="w-full"
          onClick={() => definirAssistencia(gol.id, null)}
        >
          {tr("Sem assistência")}
        </Button>
        {!modo.novo && voltar}
      </>
    );
  }

  // quem fez o gol: marcando um gol que faltou ou trocando o autor
  const golEmEdicao =
    modo?.tipo === "autor" ? jogo.gols.find((g) => g.id === modo.golId) : undefined;
  const ladoDoGol = golEmEdicao?.lado ?? (modo?.tipo === "novo-gol" ? modo.lado : null);
  if (ladoDoGol !== null) {
    const corDoGol = corTime(jogo.times[ladoDoGol]);
    const outroLado = outro(ladoDoGol);
    const corDoOutro = corTime(jogo.times[outroLado]);
    const escolher = (memberId: string | null) => {
      if (!golEmEdicao) return novoGol(ladoDoGol, memberId);
      // o gol continua do time que marcou (o placar não muda); quem virou autor não se dá assistência
      onMudar((j) => ({
        ...j,
        gols: j.gols.map((g) => (g.id === golEmEdicao.id ? { ...g, memberId } : g)),
        lances: (j.lances ?? []).filter(
          (l) => !(l.golId === golEmEdicao.id && (l.memberId === memberId || memberId === null)),
        ),
      }));
      setModo(null);
    };
    const escolhido = (m: string | null) => !!golEmEdicao && golEmEdicao.memberId === m;
    return (
      <>
        <p className="text-sm text-muted-foreground">
          {tr("{{quem}} do", {
            quem: golEmEdicao ? tr("Quem fez esse gol") : tr("Quem fez o gol"),
          })}{" "}
          <span className={cn("font-bold", corDoGol.texto)}>{nomeTime(jogo.times[ladoDoGol])}</span>
          ?
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {jogo.lados[ladoDoGol].map((m) =>
            botaoDeJogador(m, corDoGol, escolhido(m), () => escolher(m)),
          )}
          {botaoDeJogador(null, corDoGol, escolhido(null), () => escolher(null), tr("Sem autor"))}
        </div>
        {jogo.lados[outroLado].length > 0 && (
          <>
            <p className="text-xs font-semibold text-muted-foreground">
              {tr("Gol contra · jogador do")}{" "}
              <span className={cn("font-bold", corDoOutro.texto)}>
                {nomeTime(jogo.times[outroLado])}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {jogo.lados[outroLado].map((m) =>
                botaoDeJogador(m, corDoOutro, escolhido(m), () => escolher(m)),
              )}
            </div>
          </>
        )}
        {golEmEdicao && (
          <p className="text-xs text-muted-foreground">
            {tr("O gol continua do {{times}}: o placar não muda.", {
              times: nomeTime(jogo.times[ladoDoGol]),
            })}
          </p>
        )}
        {voltar}
      </>
    );
  }

  const placar = placarDoJogo(jogo);
  return (
    <>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-muted/60 px-3 py-3">
        {([0, 1] as const).map((lado) => (
          <span
            key={lado}
            className={cn(
              "truncate text-sm font-extrabold uppercase",
              corTime(jogo.times[lado]).texto,
              lado === 0 ? "order-1 text-right" : "order-3 text-left",
            )}
          >
            {nomeTime(jogo.times[lado])}
          </span>
        ))}
        <span className="order-2 text-3xl font-black text-foreground tabular-nums">
          {`${placar[0]} × ${placar[1]}`}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {tr("Toque no jogador pra marcar gol, assistência, defesa ou cartão.")}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {([0, 1] as const).map((lado) => {
          const cor = corTime(jogo.times[lado]);
          return (
            <div key={lado} className="min-w-0 space-y-1.5">
              <p
                className={cn(
                  "truncate border-b-4 pb-1 text-xs font-extrabold uppercase",
                  cor.texto,
                  cor.borda,
                )}
              >
                {nomeTime(jogo.times[lado])}
              </p>
              <BotaoGoleiro
                nome={jogo.goleiros?.[lado] ? nomeJogador(jogo.goleiros[lado]) : null}
                onClick={() => setModo({ tipo: "goleiro", lado })}
              />
              {jogo.lados[lado].map((memberId) => {
                const golsDele = jogo.gols.filter(
                  (g) => g.lado === lado && g.memberId === memberId,
                ).length;
                return (
                  <button
                    key={memberId}
                    type="button"
                    onClick={() => setModo({ tipo: "jogador", lado, memberId })}
                    className={cn(
                      "flex min-h-12 w-full items-center justify-between gap-1 rounded-xl border-2 py-2 pr-1.5 pl-2.5 text-left text-sm font-semibold text-foreground active:scale-[0.97]",
                      cor.fundo,
                      cor.borda,
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block break-words">{nomeJogador(memberId)}</span>
                      <SelosDeLance lances={lances.filter((l) => l.memberId === memberId)} />
                    </span>
                    {golsDele > 0 && (
                      <span
                        className={cn(
                          "min-w-7 shrink-0 rounded-full px-1.5 text-center text-base font-black tabular-nums",
                          cor.solido,
                          cor.sobre,
                        )}
                      >
                        {golsDele}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setModo({ tipo: "novo-gol", lado })}
                className={cn("w-full rounded-xl py-2.5 text-xs font-bold", cor.solido, cor.sobre)}
              >
                {tr("+ Gol do {{times}}", { times: nomeTime(jogo.times[lado]) })}
              </button>
              <button
                type="button"
                onClick={() => setModo({ tipo: "adicionar", lado })}
                className={cn(
                  "w-full rounded-xl border border-dashed py-2 text-xs font-bold",
                  cor.borda,
                  cor.texto,
                )}
              >
                {tr("+ Adicionar jogador")}
              </button>
            </div>
          );
        })}
      </div>

      {gols.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-bold text-muted-foreground uppercase">{tr("Gols")}</p>
          <ul className="divide-y divide-border">
            {gols.map((g) => {
              const assistencia = assistenciaDoGol(g.id);
              const doTime = golComAutorDoTime(g);
              return (
                <li key={g.id} className="flex items-center gap-2 py-2 text-sm">
                  <span
                    className={cn(
                      "size-2.5 shrink-0 rounded-full",
                      corTime(jogo.times[g.lado]).solido,
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setModo({ tipo: "autor", golId: g.id })}
                      className="block max-w-full truncate text-left font-semibold"
                    >
                      ⚽ {nomeJogador(g.memberId)}
                      {g.memberId && !doTime ? " (contra)" : ""}
                    </button>
                    {doTime && (
                      <button
                        type="button"
                        onClick={() => setModo({ tipo: "assistencia", golId: g.id, novo: false })}
                        className={cn(
                          "block max-w-full truncate text-left text-xs",
                          assistencia ? "text-muted-foreground" : "font-semibold text-primary",
                        )}
                      >
                        {assistencia
                          ? `🅰️ ${nomeJogador(assistencia.memberId)}`
                          : tr("+ Assistência")}
                      </button>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setModo({ tipo: "autor", golId: g.id })}
                    className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                  >
                    {tr("Autor")}
                  </button>
                  <button
                    type="button"
                    onClick={() => apagarGol(g.id)}
                    className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                  >
                    {tr("Apagar")}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {outrosLances.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-bold text-muted-foreground uppercase">
            {tr("Outros lances")}
          </p>
          <ul className="divide-y divide-border">
            {outrosLances.map((l) => (
              <li key={l.id} className="flex items-center gap-2 py-2 text-sm">
                <span className={cn("size-3 shrink-0 rounded", COR_DO_LANCE[l.tipo])} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{nomeJogador(l.memberId)}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {tr(NOME_DO_LANCE[l.tipo])}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onMudar((j) => ({
                      ...j,
                      lances: (j.lances ?? []).filter((x) => x.id !== l.id),
                    }))
                  }
                  className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                >
                  {tr("Apagar")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Button className="w-full" onClick={onPronto}>
        {tr("Pronto")}
      </Button>
    </>
  );
}

/** Ignora o segundo toque de um toque duplo (dedo nervoso = gol duplicado). */
function useRefDeToque() {
  const ultimo = useRef(0);
  return () => {
    const agora = Date.now();
    if (agora - ultimo.current < 500) return false;
    ultimo.current = agora;
    return true;
  };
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
