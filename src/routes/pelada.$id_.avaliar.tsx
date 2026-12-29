import { useState } from "react";
import {
  createFileRoute,
  Link,
  useNavigate,
  useParams,
  useRouter,
  useSearch,
} from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  Share2,
  SlidersHorizontal,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAvatarUrl } from "@/hooks/use-avatar";
import { useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  COLUNAS_DE_NOTA,
  NOME_DA_POSICAO,
  POSICOES_DE_AVALIACAO,
  atributosDe,
  posicaoDe,
  type Posicao,
  siglaDaPosicao,
} from "@/lib/atributos";
import { chamarPraAvaliar, fimDaJanela, janelaAberta } from "@/lib/janela-avaliacao";
import { podeGerirPelada } from "@/lib/placar/dados";
import { cn } from "@/lib/utils";
import { localeAtual, umaCasa } from "@/lib/formato";
import { tr } from "@/lib/idioma";

export const Route = createFileRoute("/pelada/$id_/avaliar")({
  ssr: false,
  // "de=pelada": veio da tela da pelada, então voltar pra ela é só dar um passo atrás
  validateSearch: (search: Record<string, unknown>): { de?: "pelada" | undefined } => ({
    de: search["de"] === "pelada" ? "pelada" : undefined,
  }),
  head: () => ({
    meta: [
      { title: tr("Avaliar jogadores · Goating") },
      {
        name: "description",
        content:
          "Dê nota de 0 a 10 para quem jogou com você e ajude a definir o overall de cada um.",
      },
      { property: "og:title", content: "Avaliar jogadores · Goating" },
      {
        property: "og:description",
        content: "As notas da galera definem o overall e o tier da cartinha de cada jogador.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Avaliar,
  errorComponent: () => <Aviso texto={tr("Não conseguimos carregar as avaliações.")} />,
  notFoundComponent: () => <Aviso texto={tr("Essa pelada não existe mais.")} />,
});

function Aviso({ texto }: { texto: string }) {
  return (
    <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm text-muted-foreground">{texto}</p>
      <Button asChild>
        <Link to="/">{tr("Voltar ao feed")}</Link>
      </Button>
    </div>
  );
}

/** As notas de uma avaliação: a lista muda com a posição em que a pessoa jogou. */
type Lista = ReturnType<typeof atributosDe>;
type Atributos = Record<string, number>;

const NOTA_PADRAO = 7;

function atributosIguais(lista: Lista, valor: number): Atributos {
  return Object.fromEntries(lista.map((a) => [a.chave, valor]));
}

/** Todas as colunas de nota vazias: a avaliação grava só as do tipo dela. */
function colunasNulas() {
  return Object.fromEntries(COLUNAS_DE_NOTA.map((c) => [c, null])) as Record<string, null>;
}

/** Nota geral = média simples dos atributos (mesma regra do trigger no banco). */
function mediaGeral(lista: Lista, attrs: Atributos) {
  const soma = lista.reduce((acc, a) => acc + (attrs[a.chave] ?? 0), 0);
  return Math.round((soma / lista.length) * 100) / 100;
}

function todosIguais(lista: Lista, attrs: Atributos) {
  const primeiro = attrs[lista[0]!.chave];
  return lista.every((a) => attrs[a.chave] === primeiro);
}

function iniciais(nome: string) {
  return nome
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function Avaliar() {
  const { id } = useParams({ from: "/pelada/$id_/avaliar" });
  const { de } = useSearch({ from: "/pelada/$id_/avaliar" });
  const { userId, carregando } = useSession();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  // null = ainda não navegou; começa no primeiro jogador pendente.
  const [indiceEscolhido, setIndiceEscolhido] = useState<number | null>(null);
  // Rascunhos por jogador e por posição: sobrevivem a "Anterior"/"Pular".
  const [rascunhos, setRascunhos] = useState<Record<string, Atributos>>({});
  // "Jogou no gol hoje" quando quem avalia mexe na chave; sem mexer vale o perfil do jogador.
  // "Jogou de" quando quem avalia troca; sem trocar, vale a posição do perfil do jogador.
  const [posicaoManual, setPosicaoManual] = useState<Record<string, Posicao>>({});
  // Comentário digitado pra cada jogador (opcional; aparece no perfil dele, sem o meu nome).
  const [comentarios, setComentarios] = useState<Record<string, string>>({});
  // Jogadores avaliados nesta sessão (somados aos que já vieram do banco).
  const [enviadosAgora, setEnviadosAgora] = useState<Set<string>>(new Set());
  // null = automático (abre sozinho se a avaliação salva tiver atributos diferentes).
  const [detalhadoManual, setDetalhadoManual] = useState<boolean | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState(false);

  const consulta = useQuery({
    queryKey: ["avaliar", id, userId],
    enabled: !!userId,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data: pelada, error } = await supabase
        .from("matches")
        .select("id, titulo, status, finalizada_em, avaliacao_ate, crew_id, organizador_id")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!pelada) return null;

      const [{ data: parts }, { data: feitas }] = await Promise.all([
        supabase
          .from("match_participants")
          .select("user_id")
          .eq("match_id", id)
          .eq("status", "aprovado"),
        supabase
          .from("evaluations")
          .select(
            `avaliado_id, nota_geral, como_goleiro, posicao, comentario, ${COLUNAS_DE_NOTA.join(", ")}`,
          )
          .eq("match_id", id)
          .eq("avaliador_id", userId!),
      ]);

      // Avaliações que eu já fiz, para poder revisar/corrigir.
      const salvas: Record<string, { posicao: Posicao; attrs: Atributos; comentario: string }> = {};
      for (const f of (feitas ?? []) as unknown as {
        avaliado_id: string;
        nota_geral: number;
        como_goleiro: boolean;
        posicao: string | null;
        comentario: string | null;
      }[]) {
        const geral = Number(f.nota_geral);
        const notas = f as unknown as Record<string, number | null>;
        const posicao = posicaoDe(f.posicao ?? (f.como_goleiro ? "GOL" : null));
        salvas[f.avaliado_id] = {
          posicao,
          comentario: f.comentario ?? "",
          attrs: Object.fromEntries(
            atributosDe(posicao).map((a) => [
              a.chave,
              notas[a.chave] == null ? geral : Number(notas[a.chave]),
            ]),
          ),
        };
      }

      const alvos = (parts ?? []).map((p) => p.user_id).filter((uid) => uid !== userId);

      const { data: perfis } = alvos.length
        ? await supabase
            .from("profiles")
            .select("id, nome_exibicao, foto_url, posicao_preferida")
            .in("id", alvos)
        : { data: [] };

      const jogadores = alvos
        .map((uid) => {
          const p = (perfis ?? []).find((x) => x.id === uid);
          return {
            id: uid,
            nome: p?.nome_exibicao ?? tr("Jogador"),
            foto: p?.foto_url ?? null,
            posicaoNoPerfil: posicaoDe(p?.posicao_preferida),
          };
        })
        // Ordem estável: a lista não muda enquanto a pessoa navega.
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return { pelada, jogadores, salvas, podeGerir: await podeGerirPelada(pelada, userId!) };
    },
  });

  if (carregando || consulta.isLoading) {
    return (
      <div className="app-shell space-y-3 p-4">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (!userId) {
    return <Aviso texto={tr("Entre na sua conta para avaliar os jogadores.")} />;
  }
  if (!consulta.data) return <Aviso texto={tr("Essa pelada não existe mais.")} />;

  const { pelada, jogadores, salvas, podeGerir } = consulta.data;
  if (!janelaAberta(pelada)) {
    return <Aviso texto={tr("A janela pra avaliar essa pelada já fechou.")} />;
  }

  /**
   * Volta pra tela da pelada sem empilhar: se foi de lá que a pessoa veio, é um passo atrás;
   * se veio de outro lugar (feed, link do grupo), a pelada entra no lugar desta tela.
   * Empilhando, o "voltar" da pelada trazia de novo pra cá, e ficava em círculo.
   */
  function voltarPraPelada() {
    if (de === "pelada" && router.history.canGoBack()) router.history.back();
    else void navigate({ to: "/pelada/$id", params: { id }, replace: true });
  }

  async function chamarAGalera() {
    const resultado = await chamarPraAvaliar(pelada);
    if (resultado === "copiado") toast.success(tr("Mensagem copiada. Cola no grupo!"));
  }

  const jaEnviado = (uid: string) => uid in salvas || enviadosAgora.has(uid);
  const totalEnviados = jogadores.filter((j) => jaEnviado(j.id)).length;
  const primeiroPendente = jogadores.findIndex((j) => !jaEnviado(j.id));
  const indice = indiceEscolhido ?? primeiroPendente;
  const jogador = indice >= 0 ? jogadores[indice] : undefined;

  const horaDoFim =
    fimDaJanela(pelada)?.toLocaleTimeString(localeAtual(), {
      hour: "2-digit",
      minute: "2-digit",
    }) ?? null;

  function irPara(i: number) {
    setIndiceEscolhido(i);
    setDetalhadoManual(null);
    setConcluido(false);
  }

  if (concluido || !jogador) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-mint-soft">
          <Check className="size-8 text-primary" />
        </div>
        <h1 className="text-xl font-extrabold text-foreground">
          {jogadores.length === 0 ? tr("Ninguém para avaliar") : tr("Avaliações enviadas!")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {jogadores.length === 0
            ? tr("Não tem outros jogadores confirmados nessa pelada.")
            : tr(
                "Você avaliou {{totalEnviados}} de {{jogadores}}. Até a janela fechar{{as}} dá para revisar suas notas.",
                {
                  totalEnviados,
                  jogadores: jogadores.length,
                  as: horaDoFim ? tr(", às {{horaDoFim}},", { horaDoFim }) : "",
                },
              )}
        </p>
        <div className="flex flex-col gap-2">
          {jogadores.length > 0 && (
            <Button variant="outline" onClick={() => irPara(0)}>
              {tr("Revisar minhas notas")}
            </Button>
          )}
          {pelada.crew_id && (
            <Button asChild variant="outline">
              <Link to="/turma/$id" params={{ id: pelada.crew_id }} search={{ aba: "notas" }}>
                {tr("Avaliar a turma também")}
              </Link>
            </Button>
          )}
          {podeGerir && (
            <Button variant="outline" onClick={() => void chamarAGalera()}>
              <Share2 className="mr-2 size-4" /> {tr("Chamar a galera pra avaliar")}
            </Button>
          )}
          <Button onClick={voltarPraPelada}>{tr("Voltar para a pelada")}</Button>
        </div>
      </div>
    );
  }

  const salva = salvas[jogador.id];
  const posicao = posicaoManual[jogador.id] ?? salva?.posicao ?? jogador.posicaoNoPerfil;
  const lista = atributosDe(posicao);
  const chaveRascunho = `${jogador.id}:${posicao}`;
  const attrs: Atributos =
    rascunhos[chaveRascunho] ??
    // a avaliação salva só serve de ponto de partida se foi na mesma posição
    (salva?.posicao === posicao ? salva.attrs : undefined) ??
    atributosIguais(lista, NOTA_PADRAO);
  const notaGeral = mediaGeral(lista, attrs);
  const detalhado = detalhadoManual ?? !todosIguais(lista, attrs);
  const enviadoEste = jaEnviado(jogador.id);
  const ultimo = indice + 1 >= jogadores.length;
  const comentario = comentarios[jogador.id] ?? salva?.comentario ?? "";

  function setAttrs(novos: Atributos) {
    setRascunhos((r) => ({ ...r, [chaveRascunho]: novos }));
  }

  // Modo rápido: a nota geral puxa todos os atributos junto.
  function mudarGeral(valor: number) {
    setAttrs(atributosIguais(lista, valor));
  }

  // Modo detalhado: cada atributo muda sozinho e a geral vira a média.
  function mudarAtributo(chave: string, valor: number) {
    setAttrs({ ...attrs, [chave]: valor });
  }

  async function enviar() {
    if (!jogador) return;
    setEnviando(true);
    // Avaliação rápida grava só a nota geral: atributos nulos não entram nas médias
    // do radar. Só grava os atributos quando a pessoa usou a detalhada.
    const usouDetalhada = detalhado || !todosIguais(lista, attrs);
    const payload = {
      ...colunasNulas(),
      ...(usouDetalhada ? attrs : {}),
      nota_geral: notaGeral,
      posicao,
      como_goleiro: posicao === "GOL",
      comentario: comentario.trim() || null,
      // quem avalia nesta tela viu o aviso: quem é Premium pode ver que a nota foi dela
      identificavel: true,
    };

    let erro: { code?: string } | null = null;
    if (enviadoEste) {
      const { data, error } = await supabase
        .from("evaluations")
        .update(payload)
        .eq("match_id", id)
        .eq("avaliador_id", userId!)
        .eq("avaliado_id", jogador.id)
        .select("id");
      erro = error ?? (data?.length ? null : { code: "sem_permissao" });
    } else {
      const { error } = await supabase.from("evaluations").insert({
        match_id: id,
        avaliador_id: userId!,
        avaliado_id: jogador.id,
        ...payload,
      });
      erro = error;
    }
    setEnviando(false);

    if (erro) {
      console.error(tr("avaliação não salva"), erro);
      toast.error(
        erro.code === "sem_permissao"
          ? tr("Não deu pra atualizar: a janela de avaliação pode ter fechado.")
          : tr("Não deu pra enviar essa avaliação."),
      );
      return;
    }

    toast.success(
      enviadoEste
        ? tr("Nota de {{nome}} atualizada.", { nome: jogador.nome })
        : tr("Nota enviada para {{nome}}.", { nome: jogador.nome }),
    );
    setEnviadosAgora((s) => new Set(s).add(jogador.id));
    // Cards e detalhe da pelada passam a refletir "já avaliei".
    void queryClient.invalidateQueries({ queryKey: ["pelada", id] });
    void queryClient.invalidateQueries({ queryKey: ["feed"] });
    void queryClient.invalidateQueries({ queryKey: ["comentarios", jogador.id] });
    if (ultimo) {
      setConcluido(true);
    } else {
      irPara(indice + 1);
    }
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-primary px-4 pt-4 pb-5">
        <div className="flex items-center gap-3">
          <button aria-label={tr("Voltar")} onClick={voltarPraPelada}>
            <ArrowLeft className="size-5 text-primary-foreground" />
          </button>
          <span className="flex-1 text-xs font-semibold tracking-wide text-mint uppercase">
            {tr("Avaliação pós-pelada")}
          </span>
          {podeGerir && (
            <button
              type="button"
              onClick={() => void chamarAGalera()}
              className="flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1.5 text-xs font-bold text-primary-foreground"
            >
              <Share2 className="size-3.5" /> {tr("Chamar a galera")}
            </button>
          )}
        </div>
        <h1 className="mt-3 text-xl font-extrabold text-primary-foreground">{pelada.titulo}</h1>
        <p className="mt-1 text-sm text-mint">
          {tr("Jogador {{atual}} de {{total}}", { atual: indice + 1, total: jogadores.length })} ·{" "}
          {totalEnviados === 1
            ? tr("1 avaliado")
            : tr("{{totalEnviados}} avaliados", { totalEnviados })}
        </p>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-primary-foreground/15">
          <div
            className="h-full rounded-full bg-mint transition-all"
            style={{ width: `${(totalEnviados / jogadores.length) * 100}%` }}
          />
        </div>
      </header>

      <div className="flex-1 space-y-4 p-4">
        <p className="rounded-2xl bg-mint-soft px-4 py-2.5 text-xs text-primary">
          {tr(
            "Seja justo: depois que as avaliações fecham, quem é Premium pode ver as notas que você deu pra ele. Os comentários continuam anônimos.",
          )}
        </p>
        <div className="flex items-center gap-3 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
          <FotoDoAvaliado nome={jogador.nome} foto={jogador.foto} />
          <div className="flex-1">
            <p className="text-base font-bold text-foreground">{jogador.nome}</p>
            <p className="text-xs text-muted-foreground">{tr("Notas de 0 a 10")}</p>
          </div>
          {enviadoEste && (
            <span className="flex items-center gap-1 rounded-full bg-mint-soft px-2 py-1 text-[11px] font-semibold text-primary">
              <Check className="size-3" /> {tr("Avaliado")}
            </span>
          )}
        </div>

        {/* cada posição é avaliada pelas habilidades dela; já vem marcada a do perfil do jogador */}
        <div className="space-y-2 rounded-2xl bg-card px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-sm font-semibold text-foreground">
            {tr("Jogou de")}{" "}
            <span className="text-primary">{tr(NOME_DA_POSICAO[posicao]).toLowerCase()}</span>
          </p>
          <div className="grid grid-cols-6 gap-1">
            {POSICOES_DE_AVALIACAO.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={p === posicao}
                aria-label={tr(NOME_DA_POSICAO[p])}
                onClick={() => {
                  setPosicaoManual((m) => ({ ...m, [jogador.id]: p }));
                  setDetalhadoManual(null);
                }}
                className={cn(
                  "rounded-lg py-2 text-xs font-extrabold",
                  p === posicao
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {siglaDaPosicao(p)}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {tr("{{valor}} e comportamento.", {
              valor: lista
                .slice(0, -1)
                .map((a) => a.nome)
                .join(", "),
            })}
          </p>
        </div>

        <div className="rounded-2xl bg-mint-soft p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold text-primary">
              <Star className="size-4" /> {tr("Nota geral")}
            </span>
            <span className="text-2xl font-extrabold text-primary">{umaCasa(notaGeral)}</span>
          </div>
          {detalhado ? (
            <p className="mt-2 text-xs text-primary/70">
              {tr("Calculada pela média da avaliação detalhada.")}
            </p>
          ) : (
            <Slider
              className="mt-3"
              value={[notaGeral]}
              min={0}
              max={10}
              step={0.5}
              onValueChange={(v) => mudarGeral(v[0] ?? 0)}
            />
          )}
        </div>

        <div
          className={cn(
            "rounded-2xl bg-card shadow-[var(--shadow-card)]",
            !detalhado && "border-2 border-mint/60",
          )}
        >
          <button
            type="button"
            className="flex w-full items-center gap-3 p-4 text-left"
            aria-expanded={detalhado}
            onClick={() => setDetalhadoManual(!detalhado)}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mint-soft">
              <SlidersHorizontal className="size-4 text-primary" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                {tr("Avaliação detalhada")}
                {!detalhado && !enviadoEste && (
                  <span className="rounded-full bg-mint-soft px-2 py-0.5 text-[10px] font-semibold text-primary">
                    {tr("recomendado")}
                  </span>
                )}
              </span>
              <span className="block text-xs text-muted-foreground">
                {tr("Leva 30s e deixa a nota mais justa")}
              </span>
            </span>
            <ChevronDown
              className={cn(
                "size-5 shrink-0 text-primary transition-transform",
                detalhado && "rotate-180",
              )}
            />
          </button>
          {detalhado && (
            <div className="space-y-4 px-4 pb-4">
              {lista.map((a) => (
                <div key={a.chave}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-foreground">{a.nome}</span>
                    <span className="font-bold text-primary">{umaCasa(attrs[a.chave] ?? 0)}</span>
                  </div>
                  <Slider
                    className="mt-2"
                    value={[attrs[a.chave] ?? 0]}
                    min={0}
                    max={10}
                    step={0.5}
                    onValueChange={(v) => mudarAtributo(a.chave, v[0] ?? 0)}
                  />
                </div>
              ))}
            </div>
          )}
          {!detalhado && !todosIguais(lista, attrs) && (
            <p className="px-4 pb-4 text-xs text-muted-foreground">
              {tr("Mexer na nota geral deixa todos os atributos com o mesmo valor.")}
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
          <label htmlFor="comentario" className="text-sm font-semibold text-foreground">
            {tr("Comentário (opcional)")}
          </label>
          <Textarea
            id="comentario"
            className="mt-2"
            rows={3}
            maxLength={200}
            value={comentario}
            onChange={(e) => setComentarios((c) => ({ ...c, [jogador.id]: e.target.value }))}
            placeholder={tr("Joga limpo? É pontual? Vale a pena chamar de novo?")}
          />
          <p className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground">
            <span>
              {tr("O comentário aparece no perfil de {{nome}} sem o seu nome.", {
                nome: jogador.nome.split(" ")[0],
              })}
            </span>
            <span className="shrink-0 tabular-nums">{comentario.length}/200</span>
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 mt-auto flex gap-2 border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]">
        {indice > 0 && (
          <Button
            variant="outline"
            size="icon"
            aria-label={tr("Jogador anterior")}
            disabled={enviando}
            onClick={() => irPara(indice - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
        )}
        {!ultimo && (
          <Button
            variant="outline"
            className="flex-1"
            disabled={enviando}
            onClick={() => irPara(indice + 1)}
          >
            {enviadoEste ? tr("Próximo") : tr("Pular")}
          </Button>
        )}
        <Button className="flex-1" disabled={enviando} onClick={enviar}>
          {enviadoEste
            ? tr("Atualizar nota")
            : ultimo
              ? tr("Enviar e concluir")
              : tr("Enviar nota")}
        </Button>
      </div>
    </div>
  );
}

/** O caminho da foto é de um bucket privado: sem URL assinada a imagem aparece quebrada. */
function FotoDoAvaliado({ nome, foto }: { nome: string; foto: string | null }) {
  const url = useAvatarUrl(foto);
  if (url) {
    return <img src={url} alt="" className="size-12 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
      {iniciais(nome)}
    </span>
  );
}
