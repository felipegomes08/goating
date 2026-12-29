import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Crown, Smartphone, X } from "lucide-react";
import type { PlacarAoVivo } from "@/hooks/use-placar-ao-vivo";
import { TelaAoVivo } from "@/components/goating/placar-ao-vivo";
import { Button } from "@/components/ui/button";
import {
  CORES_TIME,
  corDoTime,
  type Gol,
  type Jogo,
  type Lado,
  type Lance,
} from "@/lib/placar/estado";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

export const Route = createFileRoute("/tutorial/placar")({
  ssr: false,
  head: () => ({ meta: [{ title: tr("Como funciona o placar · Goating") }] }),
  component: DemoDoPlacar,
});

/** Elenco de mentira: nada daqui vai pro banco. */
const ELENCO: [string[], string[]] = [
  ["Pelé da Vila", "Baixinho", "Zé Gotinha", "Magrão", "Tatu"],
  ["Canhotinha", "Paredão", "Bigode", "Fominha", "Chapéu"],
];
const ids = (lado: Lado) => ELENCO[lado].map((_, i) => `demo-${lado}-${i}`);
const JOGADORES = Object.fromEntries(
  ([0, 1] as const).flatMap((lado) =>
    ELENCO[lado].map((nome, i) => [`demo-${lado}-${i}`, { nome, foto: null }]),
  ),
);
const nomeDe = (id: string) => JOGADORES[id]?.nome ?? tr("Jogador");

/**
 * Demonstração do placar ao vivo, do tutorial: em cima a pessoa marca os gols como o marcador da
 * pelada; embaixo vê a tela que a galera acompanha pelo celular, atualizando na hora.
 */
function DemoDoPlacar() {
  const navigate = useNavigate();
  const [inicio] = useState(() => Date.now() - 4 * 60_000);
  const [gols, setGols] = useState<Gol[]>([]);
  const [lances, setLances] = useState<Lance[]>([]);
  /** gol que acabou de sair, esperando a assistência */
  const [semAssistencia, setSemAssistencia] = useState<Gol | null>(null);

  const minuto = () => Math.max(1, Math.floor((Date.now() - inicio) / 60_000));

  function marcarGol(lado: Lado, memberId: string) {
    const gol: Gol = { id: crypto.randomUUID(), lado, memberId, tempo: 1, minuto: minuto() };
    setGols((g) => [...g, gol]);
    setSemAssistencia(gol);
  }

  function assistencia(memberId: string | null) {
    const gol = semAssistencia;
    setSemAssistencia(null);
    if (!gol || !memberId) return;
    setLances((l) => [
      ...l,
      {
        id: crypto.randomUUID(),
        tipo: "assistencia",
        lado: gol.lado,
        memberId,
        tempo: 1,
        minuto: gol.minuto,
        golId: gol.id,
      },
    ]);
  }

  const dados = useMemo<PlacarAoVivo>(() => {
    const jogo: Jogo = {
      id: "demo",
      times: [0, 1],
      lados: [ids(0), ids(1)],
      gols,
      lances,
      tempo: 1,
      acumuladoMs: 0,
      iniciadoEm: inicio,
      alarmado: false,
      duracaoMs: 0,
      encerrado: false,
      vencedor: null,
      goleiros: [null, "demo-1-1"],
    };
    return {
      id: "demo",
      titulo: tr("Pelada de exemplo"),
      status: "em_andamento",
      data: new Date().toISOString().slice(0, 10),
      horario: "20:00",
      nomes_times: [tr(CORES_TIME[0]!.rotulo), tr(CORES_TIME[1]!.rotulo)],
      cores_times: null,
      minutos_tempo: 10,
      tempos: 2,
      estado: { v: 1, jogos: [jogo] },
      atualizado_em: new Date().toISOString(),
      marcador: tr("Você"),
      jogadores: JOGADORES,
      ajusteDoRelogio: 0,
    };
  }, [gols, lances, inicio]);

  // artilheiro do dia, como sai no resumo da pelada
  const artilheiro = useMemo(() => {
    const conta = new Map<string, number>();
    for (const g of gols) if (g.memberId) conta.set(g.memberId, (conta.get(g.memberId) ?? 0) + 1);
    const [id, n] = [...conta.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    return id ? { nome: nomeDe(id), gols: n! } : null;
  }, [gols]);

  return (
    <div className="app-shell flex min-h-dvh flex-col bg-background pt-[var(--sa-top)]">
      <header className="flex items-center gap-3 px-4 py-3">
        <button type="button" aria-label={tr("Fechar")} onClick={() => navigate({ to: "/" })}>
          <X className="size-6 text-foreground" />
        </button>
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold text-foreground">{tr("Como funciona o placar")}</h1>
          <p className="text-xs text-muted-foreground">
            {tr("Uma pelada de mentira, só pra testar.")}
          </p>
        </div>
      </header>

      <main className="flex-1 space-y-4 px-4 pb-6">
        {/* o que o marcador faz */}
        <section className="space-y-3 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
          <div>
            <p className="text-sm font-extrabold text-foreground">{tr("1. Você marca")}</p>
            <p className="text-xs text-muted-foreground">
              {tr(
                "Na hora do jogo, quem marca o placar toca no nome de quem fez o gol. Tenta aí 👇",
              )}
            </p>
          </div>
          {semAssistencia ? (
            <div className="space-y-2 rounded-2xl bg-mint-soft p-3">
              <p className="text-sm font-bold text-primary">
                {tr("⚽ Gol de {{memberId}}! Quem deu o passe?", {
                  memberId: nomeDe(semAssistencia.memberId!),
                })}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ids(semAssistencia.lado)
                  .filter((id) => id !== semAssistencia.memberId)
                  .map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => assistencia(id)}
                      className="rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-foreground active:scale-95"
                    >
                      {nomeDe(id)}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => assistencia(null)}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground"
                >
                  {tr("Sem assistência")}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {([0, 1] as const).map((lado) => {
                const cor = corDoTime(lado);
                return (
                  <div key={lado} className="min-w-0 space-y-1.5">
                    <p className={cn("truncate text-xs font-extrabold uppercase", cor.texto)}>
                      {tr(CORES_TIME[lado]!.rotulo)}
                    </p>
                    {ids(lado).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => marcarGol(lado, id)}
                        className={cn(
                          "flex w-full items-center justify-between rounded-xl border-l-4 bg-secondary/60 px-3 py-2 text-left text-sm font-semibold text-foreground active:scale-[0.97]",
                          cor.borda,
                        )}
                      >
                        <span className="truncate">{nomeDe(id)}</span>
                        <span aria-hidden>⚽</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* o que a galera vê */}
        <div className="flex items-start gap-2 px-1">
          <Smartphone className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="text-sm">
            <span className="font-extrabold text-foreground">{tr("2. A galera vê na hora.")}</span>{" "}
            <span className="text-muted-foreground">
              {tr("Quem está no banco, em casa ou no caminho acompanha assim pelo celular:")}
            </span>
          </p>
        </div>
        {artilheiro && (
          <p className="flex items-center gap-2 rounded-2xl bg-tier-ouro/15 px-4 py-2.5 text-sm text-foreground">
            <Crown className="size-4 shrink-0 text-tier-ouro" />
            {tr("Artilheiro do dia:")} <span className="font-extrabold">{artilheiro.nome}</span> ·{" "}
            {artilheiro.gols} {artilheiro.gols === 1 ? tr("gol") : tr("gols")}
          </p>
        )}
        <TelaAoVivo dados={dados} />

        <div className="space-y-1 px-1 text-xs text-muted-foreground">
          <p className="font-extrabold text-foreground">{tr("3. No fim, tudo conta")}</p>
          <p>
            {tr(
              "Gols, assistências e vitórias vão pro ranking da turma, pra liga e pra sua cartinha. E depois a galera dá as notas e escolhe o MVP.",
            )}
          </p>
        </div>
      </main>

      <div className="sticky bottom-0 border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]">
        <Button className="w-full" size="lg" onClick={() => navigate({ to: "/" })}>
          {tr("Entendi, bora jogar!")}
        </Button>
      </div>
    </div>
  );
}
