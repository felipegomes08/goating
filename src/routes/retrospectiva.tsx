import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Play, Sparkles } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { useAvatarUrl } from "@/hooks/use-avatar";
import { useVoltar } from "@/hooks/use-voltar";
import { VisorDeArtes } from "@/components/goating/stories/visor-de-artes";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MINIMO_DE_PELADAS, carregarTemporada, temporadaAtual } from "@/lib/retrospectiva/dados";
import { telasDaTemporada } from "@/lib/retrospectiva/artes";

export const Route = createFileRoute("/retrospectiva")({
  ssr: false,
  head: () => ({ meta: [{ title: "Sua temporada · Goating" }] }),
  component: Retrospectiva,
});

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "Sua temporada": o ano do jogador em telas no jeito dos stories, cada uma compartilhável. */
function Retrospectiva() {
  const navigate = useNavigate();
  const voltar = useVoltar(() => void navigate({ to: "/" }));
  const { userId, carregando } = useSession();
  const ano = temporadaAtual();
  const [vendo, setVendo] = useState(false);
  const [abriuSozinho, setAbriuSozinho] = useState(false);

  const temporada = useQuery({
    queryKey: ["retrospectiva", userId, ano],
    enabled: !!userId,
    staleTime: 10 * 60_000,
    queryFn: () => carregarTemporada(userId!, ano),
  });
  const fotoUrl = useAvatarUrl(temporada.data?.fotoCaminho);
  const dados = temporada.data;
  const temJogo = !!dados && dados.peladas >= MINIMO_DE_PELADAS;

  // a foto entra na arte: espera ela (se tiver) antes de montar as telas
  const fotoPronta = !dados?.fotoCaminho || !!fotoUrl;
  const telas = useMemo(
    () => (dados && temJogo && fotoPronta ? telasDaTemporada(dados, fotoUrl) : []),
    [dados, temJogo, fotoPronta, fotoUrl],
  );

  // quem chega aqui quer ver: abre o story sozinho na primeira vez
  useEffect(() => {
    if (!abriuSozinho && telas.length > 0) {
      setAbriuSozinho(true);
      setVendo(true);
    }
  }, [abriuSozinho, telas.length]);

  if (!carregando && !userId) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">Entre na sua conta para ver sua temporada.</p>
        <Button asChild>
          <Link to="/auth">Entrar no Goating</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col bg-primary text-primary-foreground">
      <header className="flex items-center gap-2 px-4 pt-4">
        <button
          type="button"
          aria-label="Voltar"
          onClick={voltar}
          className="flex size-9 items-center justify-center rounded-full bg-white/12 active:scale-95"
        >
          <ArrowLeft className="size-5" />
        </button>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 pb-16 text-center">
        <Sparkles className="size-10 text-tier-ouro" />
        <div>
          <p className="text-xs font-semibold tracking-wide text-mint uppercase">Retrospectiva</p>
          <h1 className="mt-1 text-3xl font-extrabold">Sua temporada {ano}</h1>
        </div>

        {carregando || temporada.isLoading ? (
          <Skeleton className="h-12 w-56 rounded-full bg-white/15" />
        ) : temporada.isError ? (
          <p className="text-sm text-primary-foreground/80">
            Não deu pra montar sua temporada agora. Confere a internet e tenta de novo.
          </p>
        ) : !temJogo ? (
          <div className="space-y-3">
            <p className="text-sm text-primary-foreground/85">
              Sua temporada está só começando: você ainda não tem pelada com placar finalizado em{" "}
              {ano}.
            </p>
            <p className="text-sm text-primary-foreground/70">
              Entra em campo e a sua retrospectiva aparece aqui. Bora!
            </p>
            <Button asChild variant="secondary">
              <Link to="/">Ver peladas da cidade</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="max-w-xs text-sm text-primary-foreground/85">
              {contar(dados.peladas, "pelada", "peladas")}, {contar(dados.gols, "gol", "gols")} e{" "}
              {contar(dados.assistencias, "assistência", "assistências")}. Toque pra ver tudo e
              compartilhar cada tela.
            </p>
            <Button
              size="lg"
              disabled={telas.length === 0}
              onClick={() => setVendo(true)}
              className="rounded-full bg-tier-ouro px-8 font-extrabold text-primary hover:bg-tier-ouro/90"
            >
              <Play className="mr-2 size-4 fill-current" /> Ver minha temporada
            </Button>
          </>
        )}
      </main>

      {vendo && telas.length > 0 && (
        <VisorDeArtes
          chave={`temporada-${ano}-${userId}`}
          titulo={`Sua temporada ${ano}`}
          telas={telas}
          onFechar={() => setVendo(false)}
        />
      )}
    </div>
  );
}
