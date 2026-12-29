import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { MapPin, Plus, Shield, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession, usePerfil } from "@/hooks/use-session";
import { useMinhasTurmas, useTurmasDaCidade } from "@/hooks/use-turmas";
import { useChatsNaoLidos } from "@/hooks/use-chat";
import { BottomNav } from "@/components/goating/bottom-nav";
import { Sino } from "@/components/goating/sino";
import { PuxarParaAtualizar } from "@/components/goating/puxar-para-atualizar";
import { CartaoTurma } from "@/components/goating/cartao-turma";
import { CartaoTurmaDaCidade } from "@/components/goating/cartao-turma-da-cidade";
import { RedeDeJogadores } from "@/components/goating/rede-de-jogadores";
import { EmBreve } from "@/components/goating/em-breve";
import { Segmentos, TituloGrande, classeSegmento } from "@/components/goating/titulo-grande";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { tr } from "@/lib/idioma";

export const Route = createFileRoute("/turmas")({
  ssr: false,
  // a mesma tela mostra as turmas (padrão), os times (em breve) ou os jogadores que a pessoa segue
  validateSearch: (
    search: Record<string, unknown>,
  ): { ver?: "jogadores" | "times" | undefined } => ({
    ver: search["ver"] === "jogadores" || search["ver"] === "times" ? search["ver"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: tr("Minhas turmas · Goating") },
      {
        name: "description",
        content: "As turmas do seu futebol: placar, artilharia e ranking da galera.",
      },
    ],
  }),
  component: MinhasTurmas,
});

function MinhasTurmas() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { ver } = useSearch({ from: "/turmas" });
  const vendoJogadores = ver === "jogadores";
  const vendoTimes = ver === "times";
  const { userId, carregando } = useSession();
  const { data: perfil } = usePerfil(userId);
  const turmas = useMinhasTurmas(userId);
  const daCidade = useTurmasDaCidade(perfil?.cidade, userId);
  const chats = useChatsNaoLidos(userId);
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!carregando && !userId) navigate({ to: "/auth", replace: true });
  }, [carregando, userId, navigate]);

  async function criarTurma() {
    if (!userId || !nome.trim()) return;
    setOcupado(true);
    try {
      const { data: turma, error } = await supabase
        .from("crews")
        .insert({ dono_id: userId, nome: nome.trim() })
        .select("id")
        .single();
      if (error) throw error;
      // o dono já entra como jogador da própria turma
      const { error: erroMembro } = await supabase
        .from("crew_members")
        .insert({ crew_id: turma.id, user_id: userId, nome: perfil?.nome_exibicao ?? "Eu" });
      if (erroMembro) throw erroMembro;
      await queryClient.invalidateQueries({ queryKey: ["minhas-turmas-resumo"] });
      await queryClient.invalidateQueries({ queryKey: ["minhas-turmas"] });
      await navigate({ to: "/turma/$id", params: { id: turma.id }, search: { aba: "membros" } });
    } catch {
      toast.error(tr("Não deu pra criar a turma. Confere a internet."));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background">
      <TituloGrande
        titulo={vendoJogadores ? tr("Jogadores") : vendoTimes ? tr("Times") : tr("Turmas")}
        subtitulo={
          vendoJogadores
            ? tr("Quem você segue e quem vale a pena seguir.")
            : vendoTimes
              ? tr("O seu time fixo, pra disputar campeonatos.")
              : tr("O futebol fixo da galera, com placar e ranking.")
        }
        acao={
          <span className="flex shrink-0 items-center gap-2">
            {!criando && !vendoJogadores && !vendoTimes && (
              <Button
                size="sm"
                className="shrink-0"
                data-tour="criar-turma"
                onClick={() => setCriando(true)}
              >
                <Plus /> {tr("Criar")}
              </Button>
            )}
            <Sino />
          </span>
        }
      >
        <Segmentos colunas={3}>
          <Link to="/turmas" replace className={classeSegmento(!vendoJogadores && !vendoTimes)}>
            {tr("Turmas")}
          </Link>
          <Link
            to="/turmas"
            search={{ ver: "times" }}
            replace
            className={classeSegmento(vendoTimes)}
          >
            {tr("Times")}
          </Link>
          <Link
            to="/turmas"
            search={{ ver: "jogadores" }}
            replace
            className={classeSegmento(vendoJogadores)}
          >
            {tr("Jogadores")}
          </Link>
        </Segmentos>
      </TituloGrande>

      <main className="flex-1 space-y-3 px-4 py-4">
        {vendoTimes ? (
          <EmBreve
            icone={Shield}
            titulo={tr("Times")}
            texto={tr(
              "Monte o seu time fixo, com escudo, elenco e uniforme, pra disputar campeonatos.",
            )}
          />
        ) : vendoJogadores ? (
          userId ? (
            <RedeDeJogadores userId={userId} cidade={perfil?.cidade ?? null} />
          ) : null
        ) : (
          listaDeTurmas()
        )}
      </main>

      <PuxarParaAtualizar />
      <BottomNav />
    </div>
  );

  // chamada como função, não como componente: assim o campo de criar turma não perde o foco a cada tecla
  function listaDeTurmas() {
    return (
      <>
        {criando ? (
          <div className="space-y-2 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
            <p className="text-sm font-bold text-foreground">{tr("Nome da turma")}</p>
            <Input
              autoFocus
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void criarTurma();
              }}
              placeholder={tr("Pelada de quinta")}
            />
            <p className="text-xs text-muted-foreground">
              {tr("Depois é só chamar a galera pelo link e criar as peladas dentro dela.")}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setCriando(false)}>
                {tr("Cancelar")}
              </Button>
              <Button className="flex-1" disabled={ocupado || !nome.trim()} onClick={criarTurma}>
                {tr("Criar turma")}
              </Button>
            </div>
          </div>
        ) : null}

        <Secao titulo={tr("Suas turmas")} />
        {carregando || turmas.isLoading ? (
          [0, 1].map((i) => <Skeleton key={i} className="h-32 w-full rounded-3xl" />)
        ) : turmas.isError ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {tr("Não conseguimos carregar suas turmas.")}
          </p>
        ) : (turmas.data ?? []).length === 0 ? (
          <div className="space-y-2 rounded-3xl bg-card px-4 py-6 text-center shadow-[var(--shadow-card)]">
            <Users className="mx-auto size-9 text-muted-foreground" />
            <p className="text-base font-semibold text-foreground">
              {tr("Você ainda não está em nenhuma turma")}
            </p>
            <p className="text-sm text-muted-foreground">
              {tr("Crie a do seu futebol, ou peça pra entrar numa da cidade aqui embaixo.")}
            </p>
          </div>
        ) : (
          (turmas.data ?? []).map((t) => (
            <CartaoTurma
              key={t.crew_id}
              turma={t}
              naoLidas={chats.silenciado(t.crew_id) ? 0 : chats.naoLidas(t.crew_id)}
            />
          ))
        )}

        {/* turmas ativas da cidade em que eu não estou, com quem eu sigo nelas */}
        {!perfil?.cidade ? (
          !carregando && perfil ? (
            <Link
              to="/perfil"
              className="mt-2 flex items-center gap-2 rounded-2xl bg-secondary/60 px-4 py-3 text-sm text-muted-foreground"
            >
              <MapPin className="size-4 shrink-0" />
              {tr("Escolha sua cidade no perfil pra ver as turmas perto de você.")}
            </Link>
          ) : null
        ) : daCidade.isLoading ? (
          <Skeleton className="mt-4 h-24 w-full rounded-3xl" />
        ) : (daCidade.data ?? []).length > 0 ? (
          <>
            <Secao
              titulo={tr("Turmas em {{cidade}}", { cidade: perfil.cidade.split(" - ")[0] })}
              subtitulo={tr("As mais ativas agora. Toque pra ver e pedir pra entrar.")}
            />
            {(daCidade.data ?? []).map((t) => (
              <CartaoTurmaDaCidade key={t.crew_id} turma={t} />
            ))}
          </>
        ) : null}
      </>
    );
  }
}

function Secao({ titulo, subtitulo }: { titulo: string; subtitulo?: string }) {
  return (
    <div className="px-1 pt-3 first:pt-0">
      <h2 className="text-lg font-extrabold text-foreground">{titulo}</h2>
      {subtitulo && <p className="text-xs text-muted-foreground">{subtitulo}</p>}
    </div>
  );
}
