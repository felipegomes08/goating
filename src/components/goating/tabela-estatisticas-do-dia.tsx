import { useState } from "react";
import { ChevronDown, ChevronUp, Crown } from "lucide-react";
import { SeloPremium } from "@/components/goating/selo-premium";
import { cn } from "@/lib/utils";
import type { LinhaElenco } from "@/lib/placar/dados";
import { tr } from "@/lib/idioma";

type Coluna = "nome" | "jogos" | "vitorias" | "gols" | "assistencias" | "defesas" | "cartoes";

const COLUNAS: { id: Exclude<Coluna, "nome">; rotulo: string; titulo: string }[] = [
  { id: "jogos", rotulo: "J", titulo: "Jogos" },
  { id: "vitorias", rotulo: "V", titulo: "Vitórias" },
  { id: "gols", rotulo: "G", titulo: "Gols" },
  { id: "assistencias", rotulo: "A", titulo: "Assistências" },
  { id: "defesas", rotulo: "DF", titulo: "Defesas épicas" },
  { id: "cartoes", rotulo: "CT", titulo: "Cartões" },
];

const cartoesDe = (j: LinhaElenco) => j.amarelos + j.azuis + j.vermelhos;
const valor = (j: LinhaElenco, c: Exclude<Coluna, "nome">) =>
  c === "cartoes" ? cartoesDe(j) : j[c];

/**
 * Números de cada jogador no dia, numa tabela só: toca no cabeçalho pra ordenar (de novo inverte).
 * Começa pela artilharia; empate desempata por assistências e depois pelo nome.
 */
export function TabelaEstatisticasDoDia({
  elenco,
  nomeTime,
  corTexto,
  ehPremium,
}: {
  elenco: LinhaElenco[];
  nomeTime: (time: number) => string;
  corTexto: (time: number) => string;
  ehPremium: (userId: string | null) => boolean;
}) {
  const [coluna, setColuna] = useState<Coluna>("gols");
  const [crescente, setCrescente] = useState(false);

  // quem nem entrou em campo e não tem número nenhum fica de fora
  const jogadores = elenco.filter(
    (j) => j.jogos > 0 || j.gols + j.assistencias + j.defesas + cartoesDe(j) > 0,
  );
  const maisGols = Math.max(0, ...jogadores.map((j) => j.gols));

  const ordenados = [...jogadores].sort((a, b) => {
    const porNome = a.nome.localeCompare(b.nome, "pt-BR");
    if (coluna === "nome") return crescente ? porNome : -porNome;
    const diferenca = valor(a, coluna) - valor(b, coluna);
    if (diferenca !== 0) return crescente ? diferenca : -diferenca;
    return b.gols - a.gols || b.assistencias - a.assistencias || porNome;
  });

  function ordenarPor(c: Coluna) {
    if (c === coluna) setCrescente((v) => !v);
    else {
      setColuna(c);
      // nome começa de A a Z; número começa do maior
      setCrescente(c === "nome");
    }
  }

  const seta = (c: Coluna) =>
    c !== coluna ? null : crescente ? (
      <ChevronUp className="size-3" />
    ) : (
      <ChevronDown className="size-3" />
    );

  const ariaSort = (c: Coluna) =>
    c === coluna ? (crescente ? "ascending" : "descending") : ("none" as const);

  if (jogadores.length === 0) {
    return (
      <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
        <h2 className="mb-1 text-sm font-bold text-foreground">{tr("Estatísticas do dia")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("Ninguém marcou (ou os gols ficaram sem autor).")}
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
      <h2 className="text-sm font-bold text-foreground">{tr("Estatísticas do dia")}</h2>
      <p className="mb-2 text-xs text-muted-foreground">
        {tr("Toque no título da coluna pra ordenar.")}
      </p>
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="text-[10px] text-muted-foreground uppercase">
            <th aria-sort={ariaSort("nome")} className="text-left font-semibold">
              <button
                type="button"
                onClick={() => ordenarPor("nome")}
                className={cn(
                  "flex items-center gap-0.5 py-1 uppercase",
                  coluna === "nome" && "text-foreground",
                )}
              >
                {tr("Jogador")} {seta("nome")}
              </button>
            </th>
            {COLUNAS.map((c) => (
              <th key={c.id} aria-sort={ariaSort(c.id)} className="w-8 font-semibold">
                <button
                  type="button"
                  title={tr(c.titulo)}
                  aria-label={tr("Ordenar por {{titulo}}", { titulo: tr(c.titulo).toLowerCase() })}
                  onClick={() => ordenarPor(c.id)}
                  className={cn(
                    "flex w-full items-center justify-center py-1 uppercase",
                    coluna === c.id && "font-extrabold text-foreground",
                  )}
                >
                  {tr(c.rotulo)}
                  {seta(c.id)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {ordenados.map((j) => (
            <tr key={j.memberId} className="text-center tabular-nums">
              <td className="py-2 text-left">
                <span className="flex min-w-0 items-center gap-1">
                  {maisGols > 0 && j.gols === maisGols && (
                    <Crown
                      className="size-3.5 shrink-0 text-tier-ouro"
                      aria-label={tr("Artilheiro")}
                    />
                  )}
                  <span className="truncate font-semibold">{j.nome}</span>
                  {ehPremium(j.userId) && <SeloPremium />}
                </span>
                {j.time !== null && (
                  <span
                    className={cn(
                      "block truncate text-[10px] font-bold uppercase",
                      corTexto(j.time),
                    )}
                  >
                    {nomeTime(j.time)}
                  </span>
                )}
              </td>
              {COLUNAS.map((c) => {
                const n = valor(j, c.id);
                return (
                  <td
                    key={c.id}
                    className={cn(
                      n === 0 ? "text-muted-foreground/50" : "font-semibold",
                      coluna === c.id && n > 0 && "font-extrabold text-foreground",
                    )}
                  >
                    {c.id === "cartoes" && n > 0 ? (
                      <span
                        title={tr("{{amarelos}} amarelo, {{azuis}} azul, {{vermelhos}} vermelho", {
                          amarelos: j.amarelos,
                          azuis: j.azuis,
                          vermelhos: j.vermelhos,
                        })}
                        className={cn(
                          "inline-flex h-5 min-w-3.5 items-center justify-center rounded-sm px-0.5 text-[11px] text-white",
                          j.vermelhos > 0
                            ? "bg-red-600"
                            : j.azuis > 0
                              ? "bg-blue-600"
                              : "bg-yellow-400 text-black",
                        )}
                      >
                        {n}
                      </span>
                    ) : (
                      n
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
