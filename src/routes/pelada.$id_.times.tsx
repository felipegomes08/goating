import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ClipboardPaste,
  Link2,
  Mic,
  Palette,
  Minus,
  Pencil,
  Play,
  Plus,
  Share2,
  Shuffle,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { useVoltar } from "@/hooks/use-voltar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { BuscaJogador, type PerfilAchado } from "@/components/goating/busca-jogador";
import {
  FolhaAdicionarNomes,
  type ModoDeAdicionar,
} from "@/components/goating/folha-adicionar-nomes";
import { FolhaConfirmar } from "@/components/goating/folha-confirmar";
import { FolhaNome } from "@/components/goating/folha-nome";
import { FolhaTimes } from "@/components/goating/folha-times";
import { FolhaVincular } from "@/components/goating/folha-vincular";
import { QuadroTimes } from "@/components/goating/quadro-times";
import { cn } from "@/lib/utils";
import { ditadoDisponivel } from "@/lib/ditado";
import {
  compartilhar,
  overallDoPerfil,
  prepararTimes,
  textoDosTimes,
  type JogadorDoDia,
  type Membro,
} from "@/lib/placar/dados";
import { NOMES_PADRAO, nomeDoTime } from "@/lib/placar/estado";
import { acharMembro, lerLista } from "@/lib/placar/lista";
import {
  ESTRELAS_PADRAO,
  POSICOES,
  estrelasDoOverall,
  forcaDoJogador,
  goleirosFixosLigados,
  sortearTimes,
  type BaseDoSorteio,
} from "@/lib/placar/sorteio";
import { tr } from "@/lib/idioma";
import { siglaDaPosicao } from "@/lib/atributos";
import { juntarNomes } from "@/lib/formato";

const CHAVE_BASE = "goating-sorteio-base";

export const Route = createFileRoute("/pelada/$id_/times")({
  ssr: false,
  head: () => ({ meta: [{ title: tr("Times · Goating") }] }),
  component: TimesDaPelada,
});

function TimesDaPelada() {
  const { id } = useParams({ from: "/pelada/$id_/times" });
  const { userId, carregando } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const voltar = useVoltar(
    () => void navigate({ to: "/pelada/$id", params: { id }, replace: true }),
  );

  const consulta = useQuery({
    queryKey: ["pelada-times", id, userId],
    enabled: !!userId,
    // a tela guarda o elenco em estado local; recarregar por trás apagaria o que está sendo editado
    staleTime: Infinity,
    gcTime: 0,
    queryFn: () => prepararTimes(id, userId!),
  });

  const [jogadores, setJogadores] = useState<JogadorDoDia[]>([]);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [confirmadosFora, setConfirmadosFora] = useState<JogadorDoDia[]>([]);
  const [numTimes, setNumTimes] = useState(2);
  // nulo = automático (sem limite por time; goleiros fixos decididos pela conta)
  const [porTime, setPorTime] = useState<number | null>(null);
  const [fixosEscolha, setFixosEscolha] = useState<boolean | null>(null);
  const [nomes, setNomes] = useState<string[]>(NOMES_PADRAO(2));
  const [cores, setCores] = useState<(string | null)[]>([]);
  const [editandoTimes, setEditandoTimes] = useState(false);
  const [vinculando, setVinculando] = useState<{ memberId: string; nome: string } | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  // a cada sorteio o quadro desce pra vista e entra com um destaque rápido
  const [sorteios, setSorteios] = useState(0);
  const quadroRef = useRef<HTMLDivElement>(null);
  const [base, setBase] = useState<BaseDoSorteio>(() => {
    try {
      return localStorage.getItem(CHAVE_BASE) === "overall" ? "overall" : "estrelas";
    } catch {
      return "estrelas";
    }
  });
  const [avulso, setAvulso] = useState("");
  const [folhaNomes, setFolhaNomes] = useState<ModoDeAdicionar | null>(null);
  const [podeDitar, setPodeDitar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  // jogador do elenco que o aviso mandou olhar: pisca por um instante
  const [realce, setRealce] = useState<string | null>(null);
  /** jogador que o X marcou pra sair, esperando a confirmação */
  const [tirando, setTirando] = useState<JogadorDoDia | null>(null);
  const [renomeando, setRenomeando] = useState<{ memberId: string; nome: string } | null>(null);

  const dados = consulta.data;

  // quem do elenco já jogou outra pelada pela turma; sem conta e sem nenhuma, é "novo na turma"
  // (pode ser alguém da turma que veio com outro nome na lista colada)
  const semConta = jogadores
    .filter((j) => !j.userId)
    .map((j) => j.memberId)
    .sort();
  const comHistorico = useQuery({
    queryKey: ["historico-do-elenco", id, semConta],
    enabled: semConta.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("match_players")
        .select("member_id")
        .in("member_id", semConta)
        .neq("match_id", id);
      if (error) throw error;
      return new Set(data.map((m) => m.member_id));
    },
  });
  const novoNaTurma = (j: JogadorDoDia) =>
    !j.userId && !!comHistorico.data && !comHistorico.data.has(j.memberId);
  useEffect(() => {
    void ditadoDisponivel().then(setPodeDitar);
  }, []);
  useEffect(() => {
    if (!dados?.souOrganizador) return;
    setJogadores(dados.jogadores);
    setMembros(dados.membros);
    setConfirmadosFora(dados.confirmadosFora);
    setNumTimes(dados.pelada.num_times);
    setPorTime(dados.pelada.jogadores_por_time);
    setFixosEscolha(dados.pelada.goleiros_fixos);
    setNomes(
      (dados.pelada.nomes_times ?? NOMES_PADRAO(dados.pelada.num_times)).map((_, i, todos) =>
        nomeDoTime(todos, i),
      ),
    );
    setCores(dados.pelada.cores_times ?? []);
  }, [dados]);

  if (carregando || consulta.isLoading) {
    return (
      <div className="app-shell space-y-3 p-4">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }
  if (!dados?.souOrganizador) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {consulta.isError
            ? tr("Não conseguimos carregar os times.")
            : tr("Só o organizador ou um administrador da turma monta os times.")}
        </p>
        <Button asChild>
          <Link to="/pelada/$id" params={{ id }}>
            {tr("Voltar pra pelada")}
          </Link>
        </Button>
      </div>
    );
  }

  const pelada = dados.pelada;
  const crewId = pelada.crew_id;
  // goleiros fixos: todo GOL fica fora dos times e pega pra todo mundo
  const goleirosDoElenco = jogadores.filter((j) => j.posicao === "GOL");
  const fixos = goleirosFixosLigados(fixosEscolha, numTimes, goleirosDoElenco.length);
  const coringas = fixos ? goleirosDoElenco.map((j) => j.memberId) : [];
  const deLinha = jogadores.filter((j) => !coringas.includes(j.memberId));
  // sem limite, o "por time" mostrado é a divisão de todo mundo (12 em 2 times = 6)
  const porTimeAuto = Math.max(1, Math.ceil(deLinha.length / numTimes));
  const porTimeMostrado = porTime ?? porTimeAuto;
  const ficamDeFora = porTime ? Math.max(0, deLinha.length - porTime * numTimes) : 0;
  const times = Array.from({ length: numTimes }, (_, i) => deLinha.filter((j) => j.time === i));
  const temTimes = times.some((t) => t.length > 0);
  const prontoPraJogar = times.filter((t) => t.length > 0).length >= 2;
  const comOverall = jogadores.filter((j) => j.overall !== null).length;
  const porNome = (a: JogadorDoDia, b: JogadorDoDia) => a.nome.localeCompare(b.nome);
  const semPosicao = jogadores.filter((j) => !j.posicao).sort(porNome);
  const comNotaPadrao = jogadores
    .filter((j) => j.notaPadrao && !(base === "overall" && j.overall !== null))
    .sort(porNome);

  function irPara(memberId: string) {
    document
      .querySelector(`[data-elenco="${memberId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    setRealce(memberId);
    setTimeout(() => setRealce((r) => (r === memberId ? null : r)), 1600);
  }

  async function gravarTimes(lista: JogadorDoDia[]) {
    setJogadores(lista);
    const { error } = await supabase.from("match_players").upsert(
      // a posição na lista é a ordem dentro do time (goleiro em cima, e por aí vai)
      lista.map((j, ordem) => ({ match_id: id, member_id: j.memberId, time: j.time, ordem })),
      { onConflict: "match_id,member_id" },
    );
    if (error) toast.error(tr("Não deu pra salvar os times. Confere a internet."));
  }

  async function gravarConfig(n: number, nomesTimes: string[]) {
    setNumTimes(n);
    setNomes(nomesTimes);
    const { error } = await supabase
      .from("matches")
      .update({ num_times: n, nomes_times: nomesTimes })
      .eq("id", id);
    if (error) toast.error(tr("Não deu pra salvar a quantidade de times."));
  }

  async function gravarNomesECores(nomesTimes: string[], coresTimes: string[]) {
    const { error } = await supabase
      .from("matches")
      .update({ nomes_times: nomesTimes, cores_times: coresTimes })
      .eq("id", id);
    if (error) {
      toast.error(tr("Não deu pra salvar os nomes e as cores dos times."));
      return false;
    }
    setNomes(nomesTimes);
    setCores(coresTimes);
    return true;
  }

  async function mudarPorTime(n: number) {
    // chegou na divisão de todo mundo: volta a ser sem limite
    const valor = n >= porTimeAuto ? null : Math.max(1, n);
    setPorTime(valor);
    const { error } = await supabase
      .from("matches")
      .update({ jogadores_por_time: valor })
      .eq("id", id);
    if (error) toast.error(tr("Não deu pra salvar o limite por time."));
  }

  async function mudarGoleirosFixos(ligar: boolean) {
    setFixosEscolha(ligar);
    const { error } = await supabase.from("matches").update({ goleiros_fixos: ligar }).eq("id", id);
    if (error) {
      toast.error(tr("Não deu pra salvar a opção dos goleiros."));
      return;
    }
    if (ligar && goleirosDoElenco.some((j) => j.time !== null)) {
      // saem dos times na hora: não jogam por time nenhum
      await gravarTimes(jogadores.map((j) => (j.posicao === "GOL" ? { ...j, time: null } : j)));
    } else if (!ligar && goleirosDoElenco.length > 0) {
      toast(tr("Sorteie de novo pra colocar os goleiros nos times."));
    }
  }

  async function mudarNumTimes(n: number) {
    const nomesTimes = Array.from({ length: n }, (_, i) => nomeDoTime(nomes, i));
    await gravarConfig(n, nomesTimes);
    if (jogadores.some((j) => j.time !== null && j.time >= n)) {
      await gravarTimes(
        jogadores.map((j) => (j.time !== null && j.time >= n ? { ...j, time: null } : j)),
      );
    }
  }

  async function sortear() {
    const anterior = temTimes ? times.map((t) => t.map((j) => j.memberId)) : undefined;
    // com limite por time, quem sobra fica na espera. Quem já estava esperando continua (sortear
    // de novo é pra equilibrar, não pra trocar quem fica de fora); se não bate, vai ao acaso,
    // sem olhar estrelas, pra ninguém ficar de fora por ser fraco.
    const vagas = porTime ? porTime * numTimes : Infinity;
    let espera: string[] = [];
    if (deLinha.length > vagas) {
      const sobra = deLinha.length - vagas;
      const jaEsperando = deLinha.filter((j) => j.time === null).map((j) => j.memberId);
      espera =
        temTimes && jaEsperando.length === sobra
          ? jaEsperando
          : [...deLinha]
              .sort(() => Math.random() - 0.5)
              .slice(0, sobra)
              .map((j) => j.memberId);
    }
    const vaoJogar = deLinha.filter((j) => !espera.includes(j.memberId));
    const sorteio = sortearTimes(
      vaoJogar.map((j) => ({
        id: j.memberId,
        estrelas: forcaDoJogador(j, base),
        posicao: j.posicao,
      })),
      numTimes,
      anterior,
    );
    setSelecionado(null);
    // já sai arrumado por posição: goleiro, zaga, laterais, volantes, meias, atacantes
    const lugar = (posicao: string | null) => {
      const i = POSICOES.indexOf(posicao as (typeof POSICOES)[number]);
      return i === -1 ? POSICOES.length : i;
    };
    await gravarTimes(
      jogadores
        .map((j) => {
          // goleiro fixo e quem ficou na espera não entram em time
          const time = sorteio.findIndex((t) => t.includes(j.memberId));
          return { ...j, time: time === -1 ? null : time };
        })
        .sort((a, b) => lugar(a.posicao) - lugar(b.posicao) || a.nome.localeCompare(b.nome)),
    );
    setSorteios((n) => n + 1);
    // espera o quadro aparecer na tela antes de rolar até ele
    requestAnimationFrame(() =>
      quadroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  /** Toque num jogador seleciona; toque em outro troca os dois de lugar. */
  async function tocarJogador(memberId: string) {
    if (!selecionado) return setSelecionado(memberId);
    if (selecionado === memberId) return setSelecionado(null);
    const a = jogadores.find((j) => j.memberId === selecionado);
    const b = jogadores.find((j) => j.memberId === memberId);
    setSelecionado(null);
    if (!a || !b) return;
    // um vai pro lugar do outro: troca de time e de posição na lista (no mesmo time, só a posição)
    await gravarTimes(
      jogadores.map((j) =>
        j.memberId === a.memberId
          ? { ...b, time: a.time }
          : j.memberId === b.memberId
            ? { ...a, time: b.time }
            : j,
      ),
    );
  }

  /** Muda de time e/ou de posição. `antesDe` = quem fica logo abaixo; sem ele, vai pro fim do time. */
  async function moverJogador(memberId: string, time: number | null, antesDe?: string | null) {
    setSelecionado(null);
    const movido = jogadores.find((j) => j.memberId === memberId);
    if (!movido) return;
    const resto = jogadores.filter((j) => j.memberId !== memberId);
    const i = antesDe ? resto.findIndex((j) => j.memberId === antesDe) : -1;
    const novo = { ...movido, time };
    await gravarTimes(i >= 0 ? [...resto.slice(0, i), novo, ...resto.slice(i)] : [...resto, novo]);
  }

  function mudarBase(nova: BaseDoSorteio) {
    setBase(nova);
    try {
      localStorage.setItem(CHAVE_BASE, nova);
    } catch {
      // sem armazenamento: a escolha vale só nessa visita
    }
  }

  async function atualizarMembro(
    memberId: string,
    mudanca: { posicao?: string | null; estrelas?: number },
  ) {
    setJogadores((lista) =>
      lista.map((j) =>
        j.memberId === memberId
          ? { ...j, ...mudanca, ...(mudanca.estrelas ? { notaPadrao: false } : {}) }
          : j,
      ),
    );
    const { error } = await supabase.from("crew_members").update(mudanca).eq("id", memberId);
    if (error) toast.error(tr("Não deu pra salvar esse jogador."));
  }

  /** Corrige o nome (lista colada veio com erro). Vale pra turma inteira. */
  async function renomear(memberId: string, nome: string) {
    const { error } = await supabase.from("crew_members").update({ nome }).eq("id", memberId);
    if (error) {
      toast.error(tr("Não deu pra mudar o nome."));
      return false;
    }
    setJogadores((lista) => lista.map((j) => (j.memberId === memberId ? { ...j, nome } : j)));
    setMembros((lista) => lista.map((m) => (m.id === memberId ? { ...m, nome } : m)));
    return true;
  }

  /** O novo que veio da lista é alguém da turma: junta os dois e o elenco fica com o da turma. */
  async function vincular(origem: string, destino: Membro) {
    const { error } = await supabase.rpc("juntar_membros", {
      p_origem: origem,
      p_destino: destino.id,
    });
    if (error) {
      toast.error(tr(error.message || tr("Não deu pra vincular esse jogador.")));
      return false;
    }
    setJogadores((lista) =>
      lista.map((j) =>
        j.memberId === origem
          ? {
              ...j,
              memberId: destino.id,
              userId: destino.user_id,
              nome: destino.nome,
              posicao: destino.posicao ?? j.posicao,
              estrelas: destino.estrelas ?? j.estrelas,
              notaPadrao: destino.estrelas === null && !!j.notaPadrao,
            }
          : j,
      ),
    );
    setMembros((lista) =>
      lista
        .filter((m) => m.id !== origem)
        .map((m) => (m.id === destino.id ? { ...m, removido_em: null } : m)),
    );
    if (selecionado === origem) setSelecionado(null);
    toast.success(tr("Vinculado a {{nome}}.", { nome: destino.nome }));
    return true;
  }

  async function remover(memberId: string) {
    const removido = jogadores.find((j) => j.memberId === memberId);
    setJogadores((lista) => lista.filter((j) => j.memberId !== memberId));
    if (selecionado === memberId) setSelecionado(null);
    // quem tem conta sai da lista de confirmados também; senão voltaria sozinho pro elenco
    const { error } = removido?.userId
      ? await supabase.rpc("tirar_da_pelada", { p_match_id: id, p_user_id: removido.userId })
      : await supabase.from("match_players").delete().eq("match_id", id).eq("member_id", memberId);
    if (error) {
      toast.error(tr("Não deu pra tirar esse jogador."));
      if (removido) setJogadores((lista) => [...lista, removido]);
    }
  }

  /** Coloca no elenco do dia quem já é da turma (pelo nome) e cria quem ainda não é. */
  async function adicionarNomes(lista: { nome: string; time: number | null }[]) {
    // quem está na turma vem antes de quem já saiu: com dois nomes iguais, vale o ativo
    const conhecidos = [...membros].sort(
      (a, b) => Number(!!a.removido_em) - Number(!!b.removido_em),
    );
    const paraCriar: { nome: string; time: number | null }[] = [];
    const entradas: { membro: Membro; time: number | null }[] = [];
    for (const item of lista) {
      const membro = acharMembro(conhecidos, item.nome);
      if (membro) entradas.push({ membro, time: item.time });
      else paraCriar.push(item);
    }
    if (paraCriar.length > 0) {
      const { data: criados, error } = await supabase
        .from("crew_members")
        .insert(paraCriar.map((p) => ({ crew_id: crewId, nome: p.nome })))
        .select("*");
      if (error) throw error;
      criados.forEach((membro, i) => entradas.push({ membro, time: paraCriar[i]?.time ?? null }));
      setMembros((atuais) => [...atuais, ...criados]);
    }

    const novos: JogadorDoDia[] = [];
    let atualizados = jogadores;
    for (const { membro, time } of entradas) {
      const jaNoElenco = atualizados.some((j) => j.memberId === membro.id);
      if (jaNoElenco) {
        if (time !== null)
          atualizados = atualizados.map((j) => (j.memberId === membro.id ? { ...j, time } : j));
        continue;
      }
      if (novos.some((j) => j.memberId === membro.id)) continue;
      const conhecido = confirmadosFora.find((j) => j.memberId === membro.id);
      novos.push({
        memberId: membro.id,
        userId: membro.user_id,
        nome: membro.nome,
        posicao: conhecido?.posicao ?? membro.posicao,
        estrelas: conhecido?.estrelas ?? membro.estrelas ?? ESTRELAS_PADRAO,
        overall: conhecido?.overall ?? null,
        time,
        notaPadrao: conhecido ? !!conhecido.notaPadrao : membro.estrelas === null,
      });
    }
    setConfirmadosFora((fora) => fora.filter((f) => !novos.some((n) => n.memberId === f.memberId)));
    await gravarTimes([...atualizados, ...novos]);
    return novos.length;
  }

  /** Lista colada do WhatsApp ou nomes falados (um por linha). Devolve true se adicionou. */
  async function adicionarDaLista(texto: string) {
    const lida = lerLista(texto);
    if (lida.nomes.length === 0) {
      toast.error(tr("Não achei nenhum nome nessa lista."));
      return false;
    }
    setOcupado(true);
    try {
      if (lida.times) {
        const n = Math.min(6, lida.times.length);
        await gravarConfig(
          n,
          lida.times.slice(0, n).map((t) => t.nome),
        );
        const total = await adicionarNomes(
          lida.times.slice(0, n).flatMap((t, i) => t.jogadores.map((nome) => ({ nome, time: i }))),
        );
        toast.success(
          tr("Lista já veio com {{n}} times. {{total}} jogadores novos no elenco.", { n, total }),
        );
      } else {
        const total = await adicionarNomes(lida.nomes.map((nome) => ({ nome, time: null })));
        toast.success(
          total === 0
            ? tr("Todo mundo dessa lista já estava no elenco.")
            : tr("{{total}} {{jogador}} no elenco.", {
                total,
                jogador: total === 1 ? tr("jogador entrou") : tr("jogadores entraram"),
              }),
        );
      }
      return true;
    } catch {
      toast.error(tr("Não deu pra adicionar a lista. Confere a internet."));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  /** Um jogador só, pelo nome (quem chegou depois, quem não estava na lista). */
  async function adicionarAvulso() {
    const nome = avulso.replace(/\s+/g, " ").trim();
    if (!nome) return;
    setOcupado(true);
    try {
      const total = await adicionarNomes([{ nome, time: null }]);
      if (total === 0) toast(tr("{{nome}} já está no elenco.", { nome }));
      else toast.success(tr("{{nome}} entrou no elenco.", { nome }));
      setAvulso("");
    } catch {
      toast.error(tr("Não deu pra adicionar esse jogador. Confere a internet."));
    } finally {
      setOcupado(false);
    }
  }

  /** Quem já tem conta no Goating: entra na turma (se ainda não é) e no elenco de hoje. */
  async function adicionarConta(perfil: PerfilAchado) {
    setOcupado(true);
    try {
      let membro = membros.find((m) => m.user_id === perfil.id);
      if (!membro) {
        const { data: criado, error } = await supabase
          .from("crew_members")
          .insert({ crew_id: crewId, user_id: perfil.id, nome: perfil.nome_exibicao })
          .select("*")
          .single();
        if (error) throw error;
        membro = criado;
        setMembros((atuais) => [...atuais, criado]);
      }
      const estrelas =
        membro.estrelas ?? estrelasDoOverall(perfil.overall, perfil.avaliacoes_recebidas);
      const novo: JogadorDoDia = {
        memberId: membro.id,
        userId: perfil.id,
        nome: membro.nome,
        posicao: membro.posicao ?? perfil.posicao_preferida,
        estrelas: estrelas ?? ESTRELAS_PADRAO,
        overall: overallDoPerfil(perfil),
        time: null,
        notaPadrao: estrelas === null,
      };
      setConfirmadosFora((fora) => fora.filter((f) => f.memberId !== novo.memberId));
      await gravarTimes([...jogadores.filter((j) => j.memberId !== novo.memberId), novo]);
      toast.success(tr("{{nome}} entrou no elenco.", { nome: novo.nome }));
    } catch {
      toast.error(tr("Não deu pra adicionar esse jogador."));
    } finally {
      setOcupado(false);
    }
  }

  async function adicionarConfirmados() {
    const fora = confirmadosFora;
    setConfirmadosFora([]);
    await gravarTimes([...jogadores, ...fora]);
  }

  async function compartilharTimes() {
    const nomeDe = (ids: string[]) =>
      ids.flatMap((m) => jogadores.find((j) => j.memberId === m)?.nome ?? []);
    const naEspera = deLinha.filter((j) => j.time === null || j.time >= numTimes);
    const resultado = await compartilhar(
      textoDosTimes(pelada.titulo, nomes, times, {
        goleiros: nomeDe(coringas),
        espera: naEspera.map((j) => j.nome),
      }),
    );
    if (resultado === "copiado") toast.success(tr("Times copiados. Cola no grupo!"));
  }

  async function iniciar() {
    await queryClient.invalidateQueries({ queryKey: ["placar", id] });
    // o placar ocupa o lugar dessa tela no histórico: "voltar" de lá cai na pelada, não aqui
    await navigate({ to: "/pelada/$id/placar", params: { id }, replace: true });
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-primary px-4 pt-4 pb-5">
        <div className="flex items-center gap-3">
          <button type="button" aria-label={tr("Voltar")} onClick={voltar}>
            <ArrowLeft className="size-5 text-primary-foreground" />
          </button>
          <span className="text-xs font-semibold tracking-wide text-mint uppercase">
            {tr("Montar os times")}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-primary-foreground">{pelada.titulo}</h1>
        <p className="mt-1 text-sm text-mint">
          {tr("{{jogadores}} {{jogador}} no elenco de hoje", {
            jogadores: jogadores.length,
            jogador: jogadores.length === 1 ? tr("jogador") : tr("jogadores"),
          })}
        </p>
      </header>

      <div className="space-y-5 p-4">
        <section className="space-y-3 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
          <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Passo n={1} /> {tr("Quem vai jogar")}
          </h2>
          {/* um nome só: quem chegou depois ou não estava na lista */}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void adicionarAvulso();
            }}
          >
            <Input
              value={avulso}
              maxLength={40}
              onChange={(e) => setAvulso(e.target.value)}
              placeholder={tr("Nome do jogador")}
              aria-label={tr("Nome do jogador")}
              enterKeyHint="done"
            />
            <Button
              type="submit"
              size="icon"
              aria-label={tr("Adicionar jogador")}
              disabled={ocupado || !avulso.trim()}
              className="shrink-0"
            >
              <Plus className="size-5" />
            </Button>
          </form>
          <div className={cn("grid gap-2", podeDitar ? "grid-cols-2" : "grid-cols-1")}>
            <Button variant="outline" onClick={() => setFolhaNomes("colar")}>
              <ClipboardPaste className="mr-2 size-4" /> {tr("Colar lista do Zap")}
            </Button>
            {podeDitar && (
              <Button variant="outline" onClick={() => setFolhaNomes("falar")}>
                <Mic className="mr-2 size-4" /> {tr("Falar os nomes")}
              </Button>
            )}
          </div>
          <BuscaJogador
            ignorar={jogadores.flatMap((j) => (j.userId ? [j.userId] : []))}
            ocupado={ocupado}
            onEscolher={adicionarConta}
          />
          {confirmadosFora.length > 0 && (
            <Button variant="outline" className="w-full" onClick={adicionarConfirmados}>
              {tr("Trazer {{confirmadosFora}} {{confirmado}}", {
                confirmadosFora: confirmadosFora.length,
                confirmado:
                  confirmadosFora.length === 1
                    ? tr("confirmado que falta")
                    : tr("confirmados que faltam"),
              })}
            </Button>
          )}
        </section>

        {jogadores.length > 0 && (
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-foreground">
              <Passo n={2} /> {tr("Elenco ({{jogadores}})", { jogadores: jogadores.length })}
            </h2>
            {(semPosicao.length > 0 || comNotaPadrao.length > 0) && (
              <div className="mb-2 space-y-1.5">
                {semPosicao.length > 0 && (
                  <AvisoDoElenco onClick={() => irPara(semPosicao[0]!.memberId)}>
                    {semPosicao.length === 1
                      ? tr("{{nome}} está sem posição.", { nome: semPosicao[0]!.nome })
                      : tr("{{semPosicao}} jogadores sem posição.", {
                          semPosicao: semPosicao.length,
                        })}{" "}
                    {tr("Marque pra dividir bem defesa, meio e ataque.")}
                  </AvisoDoElenco>
                )}
                {comNotaPadrao.length > 0 && base === "estrelas" && (
                  <AvisoDoElenco onClick={() => irPara(comNotaPadrao[0]!.memberId)}>
                    {comNotaPadrao.length === 1
                      ? tr("{{nome}} está com 3★ de padrão.", { nome: comNotaPadrao[0]!.nome })
                      : tr("{{comNotaPadrao}} jogadores com 3★ de padrão.", {
                          comNotaPadrao: comNotaPadrao.length,
                        })}{" "}
                    {tr("Ajuste as estrelas pra deixar os times justos.")}
                  </AvisoDoElenco>
                )}
              </div>
            )}
            <div className="mb-2 flex gap-1 rounded-xl bg-foreground/[0.06] p-1">
              {(
                [
                  { id: "estrelas", rotulo: tr("Equilibrar por estrelas") },
                  { id: "overall", rotulo: tr("Equilibrar por overall") },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={base === o.id}
                  disabled={o.id === "overall" && comOverall === 0}
                  onClick={() => mudarBase(o.id)}
                  className={cn(
                    "flex-1 rounded-lg py-1.5 text-xs font-bold transition-colors disabled:opacity-40",
                    base === o.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                  )}
                >
                  {o.rotulo}
                </button>
              ))}
            </div>
            <p className="mb-2 text-xs text-muted-foreground">
              {base === "estrelas"
                ? tr("Posição e estrelas equilibram o sorteio. Ficam salvas pra próxima pelada.")
                : comOverall === jogadores.length
                  ? tr("Todo mundo tem overall liberado: o sorteio usa a nota do Goating.")
                  : tr(
                      "{{comOverall}} de {{jogadores}} têm overall liberado. Pros outros valem as estrelas (cada estrela = 20).",
                      { comOverall, jogadores: jogadores.length },
                    )}
              {base === "estrelas" &&
                comOverall === 0 &&
                tr(" Ninguém aqui tem overall liberado ainda.")}
            </p>
            <div className="divide-y divide-border rounded-2xl bg-card shadow-[var(--shadow-card)]">
              {[...jogadores]
                .sort((a, b) => a.nome.localeCompare(b.nome))
                .map((j) => (
                  <div
                    key={j.memberId}
                    data-elenco={j.memberId}
                    className={cn(
                      "scroll-mt-24 space-y-1.5 px-3 py-2 transition-colors",
                      realce === j.memberId && "bg-tier-ouro/15",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          aria-label={tr("Corrigir o nome de {{nome}}", { nome: j.nome })}
                          onClick={() => setRenomeando({ memberId: j.memberId, nome: j.nome })}
                          className="flex max-w-full items-center gap-1.5 text-left"
                        >
                          <span className="truncate text-sm font-semibold text-foreground">
                            {j.nome}
                          </span>
                          <Pencil className="size-3 shrink-0 text-muted-foreground" />
                        </button>
                        {novoNaTurma(j) && (
                          <button
                            type="button"
                            onClick={() => setVinculando({ memberId: j.memberId, nome: j.nome })}
                            className="mt-0.5 flex items-center gap-1 rounded-full bg-tier-ouro/15 px-2 py-0.5 text-[10px] font-bold text-amber-700"
                          >
                            <Link2 className="size-3" /> {tr("Novo na turma · já é da turma?")}
                          </button>
                        )}
                      </div>
                      {base === "overall" && j.overall !== null ? (
                        <span
                          className="text-base font-extrabold text-primary tabular-nums"
                          aria-label={tr("Overall de {{nome}}", { nome: j.nome })}
                        >
                          {j.overall}
                        </span>
                      ) : (
                        <div
                          className={cn(
                            "flex rounded-lg",
                            j.notaPadrao && "ring-1 ring-tier-ouro ring-offset-1",
                          )}
                          role="group"
                          aria-label={tr("Estrelas de {{nome}}", { nome: j.nome })}
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              aria-label={n === 1 ? tr("1 estrela") : tr("{{n}} estrelas", { n })}
                              onClick={() => atualizarMembro(j.memberId, { estrelas: n })}
                              className="p-0.5"
                            >
                              <Star
                                className={cn(
                                  "size-5",
                                  n > j.estrelas
                                    ? "text-border"
                                    : j.notaPadrao
                                      ? "fill-tier-ouro/35 text-tier-ouro/60"
                                      : "fill-tier-ouro text-tier-ouro",
                                )}
                              />
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        aria-label={tr("Tirar {{nome}} do elenco", { nome: j.nome })}
                        onClick={() => setTirando(j)}
                        className="ml-1.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                    {/* posição num toque; tocar de novo na marcada tira */}
                    <div
                      className="flex gap-1"
                      role="group"
                      aria-label={tr("Posição de {{nome}}", { nome: j.nome })}
                    >
                      {POSICOES.map((p) => (
                        <button
                          key={p}
                          type="button"
                          aria-pressed={j.posicao === p}
                          onClick={() =>
                            atualizarMembro(j.memberId, { posicao: j.posicao === p ? null : p })
                          }
                          className={cn(
                            "flex-1 rounded-md border py-1 text-[11px] font-bold transition-colors",
                            j.posicao === p
                              ? "border-primary bg-primary text-primary-foreground"
                              : j.posicao
                                ? "border-border text-muted-foreground"
                                : "border-tier-ouro/50 text-foreground/70",
                          )}
                        >
                          {siglaDaPosicao(p)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}

        {jogadores.length >= 2 && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Passo n={3} /> {tr("Times")}
            </h2>

            {/* como vai ser: já vem preenchido, só mexe quem quiser */}
            <div className="divide-y divide-border rounded-2xl bg-card px-3 shadow-[var(--shadow-card)]">
              <LinhaDeAjuste
                rotulo={tr("Times")}
                valor={numTimes}
                min={2}
                max={6}
                onMudar={(n) => void mudarNumTimes(n)}
              />
              <LinhaDeAjuste
                rotulo={tr("Jogadores por time")}
                valor={porTimeMostrado}
                min={1}
                max={porTimeAuto}
                onMudar={(n) => void mudarPorTime(n)}
                detalhe={
                  ficamDeFora > 0
                    ? tr("{{ficamDeFora}} {{fica}} na espera no sorteio", {
                        ficamDeFora,
                        fica: ficamDeFora === 1 ? tr("fica") : tr("ficam"),
                      })
                    : porTime === null
                      ? tr("Todo mundo joga. Diminua pra limitar e deixar gente na espera.")
                      : undefined
                }
              />
              {goleirosDoElenco.length > 0 && (
                <label className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">
                      {tr("🧤 Goleiros fixos")}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {fixos
                        ? tr(
                            "{{goleirosDoElenco}} {{fica}} no gol e {{pega}} pra todo mundo, sem time.",
                            {
                              goleirosDoElenco: juntarNomes(goleirosDoElenco.map((j) => j.nome)),
                              fica: goleirosDoElenco.length === 1 ? tr("fica") : tr("ficam"),
                              pega: goleirosDoElenco.length === 1 ? tr("pega") : tr("pegam"),
                            },
                          )
                        : tr("Goleiro entra no sorteio como os outros, um por time.")}
                    </span>
                  </span>
                  <Switch
                    checked={fixos}
                    onCheckedChange={(v) => void mudarGoleirosFixos(v)}
                    aria-label={tr("Goleiros fixos")}
                  />
                </label>
              )}
            </div>

            <Button variant={temTimes ? "outline" : "default"} className="w-full" onClick={sortear}>
              <Shuffle className="mr-2 size-4" />{" "}
              {temTimes ? tr("Sortear de novo") : tr("Sortear times")}
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setEditandoTimes(true)}>
              <Palette className="mr-2 size-4" /> {tr("Nome e cor dos times")}
            </Button>

            {(temTimes || selecionado) && (
              <div
                ref={quadroRef}
                key={sorteios}
                className={cn(
                  "scroll-mt-4 space-y-3",
                  sorteios > 0 && "animate-in fade-in zoom-in-95 duration-500",
                )}
              >
                <QuadroTimes
                  jogadores={jogadores}
                  coringas={coringas}
                  numTimes={numTimes}
                  nomes={nomes}
                  cores={cores}
                  base={base}
                  selecionado={selecionado}
                  onTocar={tocarJogador}
                  onMover={moverJogador}
                />
              </div>
            )}
          </section>
        )}
      </div>

      <div className="sticky bottom-0 mt-auto flex gap-2 border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]">
        <Button
          variant="outline"
          className="flex-1"
          disabled={!temTimes}
          onClick={compartilharTimes}
        >
          <Share2 className="mr-2 size-4" /> {tr("Compartilhar")}
        </Button>
        <Button className="flex-1" disabled={!prontoPraJogar} onClick={iniciar}>
          <Play className="mr-2 size-4" /> {tr("Iniciar partida")}
        </Button>
      </div>

      {vinculando && (
        <FolhaVincular
          nome={vinculando.nome}
          candidatos={membros.filter(
            (m) => m.id !== vinculando.memberId && !jogadores.some((j) => j.memberId === m.id),
          )}
          onEscolher={(m) => vincular(vinculando.memberId, m as Membro)}
          onFechar={() => setVinculando(null)}
        />
      )}

      {folhaNomes && (
        <FolhaAdicionarNomes
          modo={folhaNomes}
          onAdicionar={adicionarDaLista}
          onFechar={() => setFolhaNomes(null)}
        />
      )}

      {editandoTimes && (
        <FolhaTimes
          numTimes={numTimes}
          nomes={nomes}
          cores={cores}
          onSalvar={gravarNomesECores}
          onFechar={() => setEditandoTimes(false)}
        />
      )}

      {tirando && (
        <FolhaConfirmar
          titulo={tr("Tirar {{nome}} do elenco?", { nome: tirando.nome })}
          texto={
            tirando.userId
              ? tr("Sai da lista de confirmados e dos times de hoje. Continua na turma.")
              : tr("Sai do elenco e dos times de hoje. Continua na turma.")
          }
          acao={tr("Tirar do elenco")}
          onConfirmar={() => {
            void remover(tirando.memberId);
            setTirando(null);
          }}
          onFechar={() => setTirando(null)}
        />
      )}

      {renomeando && (
        <FolhaNome
          nomeAtual={renomeando.nome}
          nomesEmUso={membros
            .filter((m) => m.id !== renomeando.memberId && !m.removido_em)
            .map((m) => m.nome)}
          onSalvar={(nome) => renomear(renomeando.memberId, nome)}
          onFechar={() => setRenomeando(null)}
        />
      )}
    </div>
  );
}

/** Uma linha do "como vai ser": rótulo, explicação curta e o – número +. */
function LinhaDeAjuste({
  rotulo,
  valor,
  min,
  max,
  onMudar,
  detalhe,
}: {
  rotulo: string;
  valor: number;
  min: number;
  max: number;
  onMudar: (n: number) => void;
  detalhe?: string | undefined;
}) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{rotulo}</p>
        {detalhe && <p className="text-xs text-muted-foreground">{detalhe}</p>}
      </div>
      <button
        type="button"
        aria-label={tr("Diminuir {{rotulo}}", { rotulo: rotulo.toLowerCase() })}
        disabled={valor <= min}
        onClick={() => onMudar(valor - 1)}
        className="flex size-8 items-center justify-center rounded-lg bg-secondary disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
      <span className="w-6 text-center text-base font-extrabold tabular-nums">{valor}</span>
      <button
        type="button"
        aria-label={tr("Aumentar {{rotulo}}", { rotulo: rotulo.toLowerCase() })}
        disabled={valor >= max}
        onClick={() => onMudar(valor + 1)}
        className="flex size-8 items-center justify-center rounded-lg bg-secondary disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** Numerozinho dos passos da tela: 1 quem joga, 2 elenco, 3 times. */
function Passo({ n }: { n: number }) {
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-black text-primary-foreground">
      {n}
    </span>
  );
}

/** Aviso do que falta pro sorteio sair justo; tocar leva até o jogador. */
function AvisoDoElenco({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-start gap-2 rounded-xl border border-tier-ouro/50 bg-tier-ouro/10 px-3 py-2 text-left text-xs font-semibold text-amber-800"
    >
      <AlertTriangle className="mt-px size-4 shrink-0" />
      <span>{children}</span>
    </button>
  );
}
