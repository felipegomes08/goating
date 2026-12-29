import { useState } from "react";
import { createFileRoute, useNavigate, useSearch, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Lock, Minus, Plus, Repeat, Share2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession, usePerfil } from "@/hooks/use-session";
import { CampoHorario } from "@/components/goating/campo-horario";
import { CampoLocalizacao, problemaDoLink } from "@/components/goating/campo-localizacao";
import { CampoCidade } from "@/components/goating/campo-cidade";
import {
  CONFIG_PADRAO,
  ConfigJogoCampos,
  configParaPelada,
  type ConfigJogo,
} from "@/components/goating/config-jogo";
import { chaveNome } from "@/lib/placar/lista";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FUSO_DO_BRASIL, fusoDaCidade, paisDaCidade } from "@/lib/cidades";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { origemDoSite } from "@/lib/site";
import { tr } from "@/lib/idioma";

function somarHora(hhmm: string, horas: number) {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const total = (((h * 60 + m + horas * 60) % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const emMinutos = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const Route = createFileRoute("/criar")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { turma?: string | undefined } => ({
    turma: typeof search["turma"] === "string" ? search["turma"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: tr("Criar pelada · Goating") },
      {
        name: "description",
        content: "Monte sua pelada em menos de um minuto e chame a galera pelo link de convite.",
      },
      { property: "og:title", content: "Criar pelada no Goating" },
      {
        property: "og:description",
        content: "Organize sua pelada e reúna os jogadores da cidade.",
      },
    ],
  }),
  component: CriarPelada,
});

function CriarPelada() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userId, carregando } = useSession();
  const { data: perfil } = usePerfil(userId);

  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState("");
  const [horario, setHorario] = useState("19:30");
  const [horarioFim, setHorarioFim] = useState(somarHora("19:30", 1));
  const [horarioFimTocado, setHorarioFimTocado] = useState(false);
  const [descricao, setDescricao] = useState("");
  const [local, setLocal] = useState("");
  const [localLink, setLocalLink] = useState("");
  /** null = ainda não mexeu: vale a do perfil */
  const [cidade, setCidade] = useState<string | null>(null);
  const [vagas, setVagas] = useState(10);
  const [tipo, setTipo] = useState<"aberta" | "fechada">("aberta");
  const [recorrente, setRecorrente] = useState(false);
  const [repeticoes, setRepeticoes] = useState(4);
  const [enviando, setEnviando] = useState(false);
  /** "agora": já tenho a lista do WhatsApp e quero ir direto pros times e pro placar. */
  const [modo, setModo] = useState<"agendar" | "agora">("agendar");
  const [config, setConfig] = useState<ConfigJogo>(CONFIG_PADRAO);
  const { turma: turmaDaUrl } = useSearch({ from: "/criar" });
  const [turmaManual, setTurmaManual] = useState<string | null>(turmaDaUrl ?? null);

  const turmas = useQuery({
    queryKey: ["minhas-turmas", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("minhas_turmas");
      if (error) throw error;
      // só dá pra criar pelada em turma que eu gero
      return data
        .filter((t) => t.sou_dono || t.sou_admin)
        .map((t) => ({ id: t.crew_id, nome: t.nome }));
    },
  });
  const [criada, setCriada] = useState<{
    id: string;
    titulo: string;
    cidade: string;
    token: string;
    total: number;
  } | null>(null);

  if (!carregando && !userId) {
    navigate({ to: "/auth", replace: true });
  }

  const cidadeFinal = cidade ?? perfil?.cidade ?? "";
  // Pelada agendada: não pode ser no passado, o término vem depois do início
  // e ela dura pelo menos 1 hora.
  const duracaoMin = emMinutos(horarioFim) - emMinutos(horario);
  const problemaHorario =
    modo !== "agendar"
      ? null
      : data && new Date(`${data}T${horario}`).getTime() < Date.now()
        ? tr("Esse dia e horário já passaram.")
        : duracaoMin <= 0
          ? tr("O término precisa ser depois do início.")
          : duracaoMin < 60
            ? tr("A pelada precisa ter pelo menos 1 hora.")
            : null;

  const valido =
    modo === "agora"
      ? !!titulo.trim()
      : titulo.trim() &&
        data &&
        horario &&
        local.trim() &&
        cidadeFinal.trim() &&
        !problemaHorario &&
        !problemaDoLink(localLink);

  // As estatísticas somam por turma: mesmo título de antes cai na mesma turma.
  const turmaDoTitulo = (turmas.data ?? []).find((t) => chaveNome(t.nome) === chaveNome(titulo));
  const turmaEscolhida = turmaManual ?? turmaDoTitulo?.id ?? "nova";

  const DIAS = [
    tr("todo domingo"),
    tr("toda segunda"),
    tr("toda terça"),
    tr("toda quarta"),
    tr("toda quinta"),
    tr("toda sexta"),
    tr("todo sábado"),
  ];
  const diaSemana = data ? DIAS[new Date(`${data}T12:00:00`).getDay()] : null;

  function somarSemanas(iso: string, semanas: number) {
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + semanas * 7);
    return d.toISOString().slice(0, 10);
  }

  async function criar() {
    if (!valido || !userId) return;
    setEnviando(true);
    try {
      // o banco compara o horário da pelada no fuso da cidade dela
      const fuso = await fusoDaCidade(queryClient, cidadeFinal);
      const agora = new Date();
      // no Brasil vale o relógio do aparelho; fora, a hora da cidade
      const relogio = fuso === FUSO_DO_BRASIL ? {} : { timeZone: fuso };
      const hoje = agora.toLocaleDateString("sv-SE", relogio);
      const horaAgora = agora.toLocaleTimeString("sv-SE", relogio).slice(0, 5);
      const total = modo === "agendar" && recorrente ? repeticoes : 1;
      const datas =
        modo === "agora" ? [hoje] : Array.from({ length: total }, (_, i) => somarSemanas(data, i));

      let crewId = turmaEscolhida;
      if (crewId === "nova") {
        const { data: turma, error: erroTurma } = await supabase
          .from("crews")
          // a turma nasce na cidade da pelada: dela saem a moeda da cobrança e o ranking da cidade
          .insert({ dono_id: userId, nome: titulo.trim(), cidade: cidadeFinal.trim() || null })
          .select("id")
          .single();
        if (erroTurma) throw erroTurma;
        crewId = turma.id;
      }

      const { data: peladas, error } = await supabase
        .from("matches")
        .insert(
          datas.map((d) => ({
            organizador_id: userId,
            titulo: titulo.trim(),
            crew_id: crewId,
            fuso,
            ...configParaPelada(config),
            ...(modo === "agora"
              ? {
                  data: d,
                  horario: horaAgora,
                  horario_fim: somarHora(horaAgora, 2),
                  local: local.trim() || tr("A combinar"),
                  cidade: cidadeFinal.trim() || "—",
                  quantidade_vagas: 30,
                  tipo: "fechada",
                }
              : {
                  data: d,
                  horario,
                  horario_fim: horarioFim,
                  descricao: descricao.trim() || null,
                  local: local.trim(),
                  local_link: localLink.trim() || null,
                  cidade: cidadeFinal.trim(),
                  quantidade_vagas: vagas,
                  tipo,
                }),
          })),
        )
        .select();
      if (error) throw error;

      await supabase.from("match_participants").insert(
        peladas.map((p) => ({
          match_id: p.id,
          user_id: userId,
          status: "aprovado",
        })),
      );

      const links = peladas.map((p) => ({
        match_id: p.id,
        token: crypto.randomUUID().replaceAll("-", "").slice(0, 10),
      }));
      await supabase.from("match_invite_links").insert(links);

      const primeira = peladas[0];
      if (!primeira || !links[0]) throw new Error(tr("Não deu para criar a pelada."));
      if (modo === "agora") {
        // já sai do feed: ninguém vai confirmar presença, a lista vem colada
        await supabase.from("matches").update({ status: "em_andamento" }).eq("id", primeira.id);
        await navigate({ to: "/pelada/$id/times", params: { id: primeira.id }, replace: true });
        return;
      }
      setCriada({
        id: primeira.id,
        titulo: primeira.titulo,
        cidade: primeira.cidade,
        token: links[0].token,
        total: peladas.length,
      });
    } catch (err) {
      toast.error(err instanceof Error ? tr(err.message) : tr("Não deu para criar a pelada."));
    } finally {
      setEnviando(false);
    }
  }

  if (criada) {
    const link = `${origemDoSite()}/p/${criada.token}`;
    return (
      <div className="app-shell flex flex-col">
        <header className="bg-primary px-4 pt-6 pb-8 text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-primary-foreground/10">
            <Check className="size-8 text-mint" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-primary-foreground">
            {tr("Pelada criada!")}
          </h1>
          <p className="mt-1 text-sm text-mint">
            {criada.titulo} · {criada.cidade}
          </p>
          {criada.total > 1 && (
            <p className="mt-1 text-xs text-primary-foreground/70">
              {tr("Recorrente: {{total}} peladas já agendadas, uma por semana.", {
                total: criada.total,
              })}
            </p>
          )}
        </header>
        <div className="flex-1 space-y-4 p-5">
          <div className="rounded-2xl border-2 border-dashed border-mint bg-mint-soft p-4 text-center">
            <p className="text-xs font-medium text-muted-foreground">{tr("Link de convite")}</p>
            <p className="mt-1 text-sm font-bold break-all text-primary">{link}</p>
          </div>
          <Button
            className="w-full"
            onClick={() => {
              void navigator.clipboard.writeText(link);
              toast.success(tr("Link copiado!"));
            }}
          >
            <Share2 className="mr-2 size-4" /> {tr("Compartilhar link")}
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link to="/pelada/$id" params={{ id: criada.id }} replace>
              {tr("Abrir a pelada")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link to="/" replace>
              {tr("Ver no feed")}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell flex flex-col">
      <header className="flex items-center gap-3 bg-primary px-4 py-4">
        <Link to="/" aria-label={tr("Voltar")}>
          <ArrowLeft className="size-5 text-primary-foreground" />
        </Link>
        <h1 className="text-lg font-extrabold text-primary-foreground">{tr("Criar Pelada")}</h1>
      </header>

      <div className="flex-1 space-y-4 p-5">
        <div data-tour="criar-pelada" className="flex gap-1 rounded-xl bg-secondary p-1">
          {(
            [
              { id: "agendar", rotulo: tr("Agendar pelada") },
              { id: "agora", rotulo: tr("Começar agora") },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={modo === m.id}
              onClick={() => setModo(m.id)}
              className={cn(
                "flex-1 rounded-lg py-2 text-xs font-bold transition-colors",
                modo === m.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              {m.rotulo}
            </button>
          ))}
        </div>
        {modo === "agora" && (
          <p className="rounded-2xl bg-mint-soft p-3 text-xs text-foreground">
            {tr(
              "Já tem a lista do WhatsApp? Dá um nome, cria e cola a lista na próxima tela pra sortear os times e abrir o placar. Ninguém precisa ter conta.",
            )}
          </p>
        )}

        <div>
          <Label htmlFor="titulo">{tr("Título")}</Label>
          <Input
            id="titulo"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder={tr("Pelada de quinta")}
            className="mt-1"
          />
        </div>

        {(turmas.data?.length ?? 0) > 0 && (
          <div>
            <Label htmlFor="turma">{tr("Turma")}</Label>
            <select
              id="turma"
              value={turmaEscolhida}
              onChange={(e) => setTurmaManual(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground"
            >
              {(turmas.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
              <option value="nova">
                {tr("Nova turma{{valor}}", { valor: titulo.trim() ? `: ${titulo.trim()}` : "" })}
              </option>
            </select>
            <p className="mt-1 text-xs text-muted-foreground">
              {tr("Gols e vitórias somam no ranking da turma. Use a mesma turma toda semana.")}
            </p>
          </div>
        )}

        {modo === "agendar" && (
          <>
            <div>
              <Label htmlFor="data">{tr("Data")}</Label>
              {/* no iPhone o campo de data tem largura própria e vazava pra cima do vizinho:
                  linha só dele, sem a aparência nativa que força essa largura */}
              <Input
                id="data"
                type="date"
                min={new Date().toLocaleDateString("sv-SE")}
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="mt-1 block w-full min-w-0 appearance-none text-left [&::-webkit-date-and-time-value]:text-left"
              />
            </div>

            <div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="horario">{tr("Início")}</Label>
                  <CampoHorario
                    id="horario"
                    rotulo={tr("Início")}
                    valor={horario}
                    onMudar={(novo) => {
                      setHorario(novo);
                      if (!horarioFimTocado) setHorarioFim(somarHora(novo, 1));
                    }}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="horarioFim">{tr("Término")}</Label>
                  <CampoHorario
                    id="horarioFim"
                    rotulo={tr("Término")}
                    valor={horarioFim}
                    onMudar={(novo) => {
                      setHorarioFim(novo);
                      setHorarioFimTocado(true);
                    }}
                    className="mt-1"
                  />
                </div>
              </div>
              {problemaHorario ? (
                <p className="mt-1 text-xs font-medium text-destructive" role="alert">
                  {problemaHorario}
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  {tr("O término já vem 1h depois do início. Muda se sua pelada for mais longa.")}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-card p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2">
                  <Repeat className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div>
                    <Label htmlFor="recorrente">{tr("Pelada recorrente")}</Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {diaSemana
                        ? tr("Cria uma pelada nova {{diaSemana}}, toda semana", { diaSemana })
                        : tr("Repete automaticamente toda semana, no mesmo dia e horário")}
                    </p>
                  </div>
                </div>
                <Switch id="recorrente" checked={recorrente} onCheckedChange={setRecorrente} />
              </div>
              {recorrente && (
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-sm text-muted-foreground">{tr("Por quantas semanas")}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={tr("Menos semanas")}
                      onClick={() => setRepeticoes((r) => Math.max(2, r - 1))}
                      className="flex size-7 items-center justify-center rounded-lg bg-secondary"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm font-extrabold">{repeticoes}</span>
                    <button
                      type="button"
                      aria-label={tr("Mais semanas")}
                      onClick={() => setRepeticoes((r) => Math.min(12, r + 1))}
                      className="flex size-7 items-center justify-center rounded-lg bg-secondary"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <Label htmlFor="local">{tr("Local")}</Label>
              <Input
                id="local"
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                placeholder={tr("Arena Gol Society")}
                className="mt-1"
              />
            </div>

            <CampoLocalizacao valor={localLink} onMudar={setLocalLink} cidade={cidadeFinal} />

            <div>
              <CampoCidade value={cidadeFinal || null} onMudar={setCidade} />
              <p className="mt-1 text-xs text-muted-foreground">
                {tr("Usada para mostrar essa pelada no feed de quem está nessa cidade.")}
              </p>
            </div>

            <div>
              <Label>{tr("Quantidade de vagas")}</Label>
              <div className="mt-1 flex items-center justify-between rounded-xl border border-input bg-card px-3 py-2">
                <button
                  type="button"
                  aria-label={tr("Menos vagas")}
                  onClick={() => setVagas((v) => Math.max(2, v - 1))}
                  className="flex size-8 items-center justify-center rounded-lg bg-secondary"
                >
                  <Minus className="size-4" />
                </button>
                <span className="text-lg font-extrabold">{vagas}</span>
                <button
                  type="button"
                  aria-label={tr("Mais vagas")}
                  onClick={() => setVagas((v) => Math.min(30, v + 1))}
                  className="flex size-8 items-center justify-center rounded-lg bg-secondary"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>

            <div>
              <Label>{tr("Tipo de pelada")}</Label>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTipo("aberta")}
                  className={cn(
                    "rounded-2xl border p-3 text-left transition-colors",
                    tipo === "aberta" ? "border-mint bg-mint-soft" : "border-border bg-card",
                  )}
                >
                  <Check className="size-5 text-primary" />
                  <p className="mt-2 text-sm font-bold text-foreground">{tr("Aberta")}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {tr("Qualquer jogador entra direto até lotar as vagas.")}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setTipo("fechada")}
                  className={cn(
                    "rounded-2xl border p-3 text-left transition-colors",
                    tipo === "fechada"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card",
                  )}
                >
                  <Lock
                    className={cn("size-5", tipo === "fechada" ? "text-mint" : "text-primary")}
                  />
                  <p className="mt-2 text-sm font-bold">{tr("Fechada")}</p>
                  <p
                    className={cn(
                      "mt-1 text-[11px]",
                      tipo === "fechada" ? "text-mint" : "text-muted-foreground",
                    )}
                  >
                    {tr("Jogador solicita entrada e o organizador aprova manualmente.")}
                  </p>
                </button>
              </div>
            </div>

            <div>
              <Label htmlFor="descricao">{tr("Descrição (opcional)")}</Label>
              <Textarea
                id="descricao"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder={
                  paisDaCidade(cidadeFinal).codigo === "BR"
                    ? tr("Ex: R$15 por pessoa via Pix · link do grupo: wa.me/...")
                    : tr("Ex: valor por pessoa · link do grupo: wa.me/...")
                }
                className="mt-1"
                rows={3}
              />
            </div>
          </>
        )}

        <div>
          <h2 className="mb-3 text-sm font-bold text-foreground">{tr("Como vai ser o jogo")}</h2>
          <ConfigJogoCampos valor={config} onMudar={setConfig} />
        </div>
      </div>

      <div className="sticky bottom-0 mt-auto border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]">
        <Button
          className={cn("w-full font-semibold")}
          disabled={!valido || enviando}
          onClick={criar}
        >
          {modo === "agora" ? tr("Criar e montar os times") : tr("Criar Pelada")}
        </Button>
      </div>
    </div>
  );
}
