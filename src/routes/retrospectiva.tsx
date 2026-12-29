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
import { tr } from "@/lib/idioma";

export const Route = createFileRoute("/retrospectiva")({
  ssr: false,
  head: () => ({ meta: [{ title: tr("Sua temporada · Goating") }] }),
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
        <p className="text-sm text-muted-foreground">
          {tr("Entre na sua conta para ver sua temporada.")}
        </p>
        <Button asChild>
          <Link to="/auth">{tr("Entrar no Goating")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col bg-primary text-primary-foreground">
      <header className="flex items-center gap-2 px-4 pt-4">
        <button
          type="button"
          aria-label={tr("Voltar")}
          onClick={voltar}
          className="flex size-9 items-center justify-center rounded-full bg-white/12 active:scale-95"
        >
          <ArrowLeft className="size-5" />
        </button>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 pb-16 text-center">
        <Sparkles className="size-10 text-tier-ouro" />
        <div>
          <p className="text-xs font-semibold tracking-wide text-mint uppercase">
            {tr("Retrospectiva")}
          </p>
          <h1 className="mt-1 text-3xl font-extrabold">{tr("Sua temporada {{ano}}", { ano })}</h1>
        </div>

        {carregando || temporada.isLoading ? (
          <Skeleton className="h-12 w-56 rounded-full bg-white/15" />
        ) : temporada.isError ? (
          <p className="text-sm text-primary-foreground/80">
            {tr("Não deu pra montar sua temporada agora. Confere a internet e tenta de novo.")}
          </p>
        ) : !temJogo ? (
          <div className="space-y-3">
            <p className="text-sm text-primary-foreground/85">
              {tr(
                "Sua temporada está só começando: você ainda não tem pelada com placar finalizado em {{ano}}.",
                { ano },
              )}
            </p>
            <p className="text-sm text-primary-foreground/70">
              {tr("Entra em campo e a sua retrospectiva aparece aqui. Bora!")}
            </p>
            <Button asChild variant="secondary">
              <Link to="/">{tr("Ver peladas da cidade")}</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="max-w-xs text-sm text-primary-foreground/85">
              {tr(
                "{{peladas}}, {{gols}} e {{assistencias}}. Toque pra ver tudo e compartilhar cada tela.",
                {
                  peladas: contar(dados.peladas, tr("pelada"), tr("peladas")),
                  gols: contar(dados.gols, tr("gol"), tr("gols")),
                  assistencias: contar(dados.assistencias, tr("assistência"), tr("assistências")),
                },
              )}
            </p>
            <Button
              size="lg"
              disabled={telas.length === 0}
              onClick={() => setVendo(true)}
              className="rounded-full bg-tier-ouro px-8 font-extrabold text-primary hover:bg-tier-ouro/90"
            >
              <Play className="mr-2 size-4 fill-current" /> {tr("Ver minha temporada")}
            </Button>
          </>
        )}
      </main>

      {vendo && telas.length > 0 && (
        <VisorDeArtes
          chave={tr("temporada-{{ano}}-{{userId}}", { ano, userId })}
          titulo={tr("Sua temporada {{ano}}", { ano })}
          telas={telas}
          onFechar={() => setVendo(false)}
        />
      )}
    </div>
  );
}
