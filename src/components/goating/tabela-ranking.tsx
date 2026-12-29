import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronLeft, ChevronRight, Crown, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { umaCasa } from "@/lib/formato";
import { tr } from "@/lib/idioma";

export type LinhaRanking = {
  member_id: string;
  user_id: string | null;
  nome: string;
  jogos: number;
  vitorias: number;
  gols: number;
  assistencias: number;
  mvps: number;
  /** gols por jogo */
  media: number;
  /** 0 a 100 */
  aproveitamento: number;
};

export type ColunaRanking =
  "jogos" | "vitorias" | "gols" | "assistencias" | "mvps" | "media" | "aproveitamento";

/**
 * Desempate do ranking da turma, depois da coluna escolhida: mais vitórias, mais MVPs e, por
 * fim, menos jogos (quem fez o mesmo em menos jogos teve aproveitamento melhor). Gols e
 * assistências ficam de fora de propósito: seriam injustos com os goleiros.
 */
export function desempateDoRanking(a: LinhaRanking, b: LinhaRanking) {
  return (
    b.vitorias - a.vitorias || b.mvps - a.mvps || a.jogos - b.jogos || a.nome.localeCompare(b.nome)
  );
}

/** Sem Premium, o ranking da turma fica nessa coluna (e no período "Tudo"). */
export const COLUNA_GRATIS: ColunaRanking = "vitorias";

export const COLUNAS_RANKING: { id: ColunaRanking; sigla: string; nome: string }[] = [
  { id: "jogos", sigla: "J", nome: "jogos" },
  { id: "vitorias", sigla: "V", nome: "vitórias" },
  { id: "gols", sigla: "G", nome: "gols" },
  { id: "assistencias", sigla: "A", nome: "assistências" },
  { id: "mvps", sigla: "MVP", nome: "MVPs" },
  { id: "media", sigla: "M", nome: "gols por jogo" },
  { id: "aproveitamento", sigla: "%", nome: "aproveitamento" },
];

export const formatarMedia = (media: number) => umaCasa(media);

const valorDaColuna = (linha: LinhaRanking, coluna: ColunaRanking) =>
  coluna === "media" ? formatarMedia(linha.media) : String(linha[coluna]);

/**
 * Tabela do ranking da turma. Toque no cabeçalho de uma coluna pra ordenar por ela. Sem
 * Premium, só a coluna de vitórias ordena: as outras mostram o cadeado e chamam `onBloqueado`.
 */
export function TabelaRanking({
  linhas,
  ordem,
  onOrdenar,
  userId,
  premium = true,
  onBloqueado,
  posicoesAntes,
}: {
  linhas: LinhaRanking[];
  ordem: ColunaRanking;
  onOrdenar: (coluna: ColunaRanking) => void;
  userId: string | null;
  premium?: boolean;
  onBloqueado?: () => void;
  /** posição de cada jogador (member_id) antes da última pelada: vira a setinha de subiu/caiu */
  posicoesAntes?: Map<string, number> | null | undefined;
}) {
  return (
    <div className="overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-card)]">
      <table className="w-full table-fixed text-sm">
        <colgroup>
          <col className="w-8" />
          <col />
          {COLUNAS_RANKING.map((c) => (
            <col key={c.id} className={c.id === "media" ? "w-10" : "w-8"} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-border text-[11px] text-muted-foreground">
            <th scope="col" className="py-2 pl-2 text-center font-semibold">
              #
            </th>
            <th scope="col" className="py-2 pl-1 text-left font-semibold">
              {tr("Jogador")}
            </th>
            {COLUNAS_RANKING.map((c) => {
              const ativa = ordem === c.id;
              const trancada = !premium && c.id !== COLUNA_GRATIS;
              return (
                <th
                  key={c.id}
                  scope="col"
                  aria-sort={ativa ? "descending" : "none"}
                  className={cn("p-0", ativa && "bg-mint-soft")}
                >
                  <button
                    type="button"
                    aria-label={
                      trancada
                        ? tr("Ordenar por {{nome}}: Premium", { nome: tr(c.nome) })
                        : tr("Ordenar por {{nome}}", { nome: tr(c.nome) })
                    }
                    onClick={() => (trancada ? onBloqueado?.() : onOrdenar(c.id))}
                    className={cn(
                      "flex w-full flex-col items-center py-1.5 font-bold",
                      ativa ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {tr(c.sigla)}
                    {trancada ? (
                      <Lock className="size-2.5 text-tier-ouro" />
                    ) : (
                      <ChevronDown className={cn("size-3", ativa ? "opacity-100" : "opacity-0")} />
                    )}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {linhas.map((l, i) => {
            const eu = !!userId && l.user_id === userId;
            const antes = posicoesAntes?.get(l.member_id);
            const variacao = posicoesAntes ? (antes ? antes - (i + 1) : null) : undefined;
            return (
              <tr key={l.member_id} className={cn(eu && "bg-mint-soft/60")}>
                <td className="py-2.5 pl-2 text-center">
                  {i === 0 ? (
                    <Crown className="mx-auto size-4 text-tier-ouro" aria-label="1º" />
                  ) : (
                    <span className="block text-xs font-bold text-muted-foreground">{i + 1}</span>
                  )}
                  {variacao !== undefined && (
                    <span
                      className={cn(
                        "block text-[9px] leading-none font-extrabold",
                        variacao === null
                          ? "text-primary"
                          : variacao > 0
                            ? "text-emerald-600"
                            : variacao < 0
                              ? "text-destructive"
                              : "text-muted-foreground",
                      )}
                      aria-label={
                        variacao === null
                          ? tr("novo no ranking")
                          : variacao > 0
                            ? tr("subiu {{variacao}}", { variacao })
                            : variacao < 0
                              ? tr("caiu {{valor}}", { valor: -variacao })
                              : tr("manteve")
                      }
                    >
                      {variacao === null
                        ? tr("novo")
                        : variacao > 0
                          ? `▲${variacao}`
                          : variacao < 0
                            ? `▼${-variacao}`
                            : "–"}
                    </span>
                  )}
                </td>
                <td className="py-2.5 pr-1 pl-1">
                  {l.user_id ? (
                    <Link
                      to="/jogador/$id"
                      params={{ id: l.user_id }}
                      className={cn(
                        "block truncate text-foreground",
                        eu ? "font-extrabold" : "font-semibold",
                      )}
                    >
                      {l.nome}
                    </Link>
                  ) : (
                    <span className="block truncate font-semibold text-foreground">{l.nome}</span>
                  )}
                </td>
                {COLUNAS_RANKING.map((c) => (
                  <td
                    key={c.id}
                    className={cn(
                      "py-2.5 text-center tabular-nums",
                      ordem === c.id
                        ? "bg-mint-soft font-extrabold text-primary"
                        : "text-foreground/80",
                    )}
                  >
                    {valorDaColuna(l, c.id)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
        {COLUNAS_RANKING.map((c) => `${tr(c.sigla)} ${tr(c.nome)}`).join(" · ")}.{" "}
        {posicoesAntes && tr("Setinhas: comparando com antes da última pelada. ")}
        {premium ? (
          tr("Toque numa coluna pra ordenar.")
        ) : (
          <button
            type="button"
            onClick={onBloqueado}
            className="font-bold text-tier-ouro underline"
          >
            {tr("Ordenar pelas outras colunas é Premium")}
          </button>
        )}
      </p>
    </div>
  );
}

/**
 * Mês, Ano e Tudo do ranking da turma. Sem Premium, só o período `livre` abre: os outros
 * mostram o cadeado e chamam `onBloqueado`.
 */
export function PeriodosDoRanking<T extends string>({
  opcoes,
  valor,
  onMudar,
  premium,
  livre,
  onBloqueado,
}: {
  opcoes: { id: T; rotulo: string }[];
  valor: T;
  onMudar: (valor: T) => void;
  premium: boolean;
  livre: T;
  onBloqueado: () => void;
}) {
  return (
    <div className="flex gap-1 rounded-xl bg-foreground/[0.06] p-1">
      {opcoes.map((o) => {
        const trancado = !premium && o.id !== livre;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={valor === o.id}
            onClick={() => (trancado ? onBloqueado() : onMudar(o.id))}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold transition-colors",
              valor === o.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {tr(o.rotulo)}
            {trancado && <Lock className="size-3 text-tier-ouro" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Escolhe qual mês (ou ano) do ranking ver: ‹ outubro de 2026 ›. `voltar` 0 é o atual; não passa
 * do atual nem de `maximo` períodos pra trás.
 */
export function NavegadorDoPeriodo({
  rotulo,
  voltar,
  onMudar,
  maximo,
}: {
  rotulo: string;
  voltar: number;
  onMudar: (voltar: number) => void;
  maximo: number;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-card px-1 py-1 shadow-[var(--shadow-card)]">
      <button
        type="button"
        aria-label={tr("Período anterior")}
        disabled={voltar >= maximo}
        onClick={() => onMudar(voltar + 1)}
        className="flex size-8 items-center justify-center rounded-lg text-foreground disabled:opacity-30"
      >
        <ChevronLeft className="size-5" />
      </button>
      <span className="text-sm font-bold text-foreground first-letter:uppercase">
        {rotulo}
        {voltar === 0 && (
          <span className="ml-1 text-xs font-medium text-muted-foreground">{tr("(atual)")}</span>
        )}
      </span>
      <button
        type="button"
        aria-label={tr("Próximo período")}
        disabled={voltar <= 0}
        onClick={() => onMudar(voltar - 1)}
        className="flex size-8 items-center justify-center rounded-lg text-foreground disabled:opacity-30"
      >
        <ChevronRight className="size-5" />
      </button>
    </div>
  );
}

export type LinhaTabelaGoleiro = {
  member_id: string;
  user_id: string | null;
  nome: string;
  jogos: number;
  vitorias: number;
  sofridos: number;
  defesas: number;
  /** jogos sem sofrer gol */
  sem_sofrer: number;
  /** gols sofridos por jogo */
  media: number;
  /** jogou menos que metade das peladas do período: fica no fim, fora da disputa */
  poucosJogos: boolean;
};

export type ColunaGoleiro = "jogos" | "vitorias" | "sofridos" | "media" | "defesas" | "sem_sofrer";

export const COLUNAS_GOLEIRO: { id: ColunaGoleiro; sigla: string; nome: string }[] = [
  { id: "jogos", sigla: "J", nome: "jogos no gol" },
  { id: "vitorias", sigla: "V", nome: "vitórias" },
  { id: "sofridos", sigla: "GS", nome: "gols sofridos" },
  { id: "media", sigla: "Média", nome: "gols sofridos por jogo" },
  { id: "defesas", sigla: "D##defesas", nome: "defesas épicas" },
  { id: "sem_sofrer", sigla: "SG", nome: "jogos sem sofrer gol" },
];

/** Nessas, menos é melhor: a ordem é do menor pro maior. */
const MENOS_E_MELHOR: ColunaGoleiro[] = ["media", "sofridos"];

/**
 * Ordem dos goleiros pela coluna escolhida. Quem jogou pouco no período fica sempre no fim.
 * Padrão (média): menor média em cima, que é o critério do troféu.
 */
export function ordenarGoleiros<T extends LinhaTabelaGoleiro>(linhas: T[], coluna: ColunaGoleiro) {
  const sinal = MENOS_E_MELHOR.includes(coluna) ? 1 : -1;
  return [...linhas].sort(
    (a, b) =>
      Number(a.poucosJogos) - Number(b.poucosJogos) ||
      sinal * (a[coluna] - b[coluna]) ||
      a.media - b.media ||
      b.jogos - a.jogos ||
      a.nome.localeCompare(b.nome),
  );
}

const valorDoGoleiro = (l: LinhaTabelaGoleiro, c: ColunaGoleiro) =>
  c === "media" ? formatarMedia(l.media) : String(l[c]);

/**
 * Tabela dos goleiros: por padrão a menor média de gols sofridos por jogo em cima; toque numa
 * coluna pra ordenar por ela. Quem jogou pouco no período aparece embaixo, sem posição.
 */
export function TabelaGoleiros({
  linhas,
  userId,
  ordem,
  onOrdenar,
}: {
  linhas: LinhaTabelaGoleiro[];
  userId: string | null;
  ordem: ColunaGoleiro;
  onOrdenar: (coluna: ColunaGoleiro) => void;
}) {
  const ordenadas = ordenarGoleiros(linhas, ordem);
  const naDisputa = linhas.filter((l) => !l.poucosJogos).length;
  return (
    <div className="overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-card)]">
      <table className="w-full table-fixed text-sm">
        <colgroup>
          <col className="w-8" />
          <col />
          {COLUNAS_GOLEIRO.map((c) => (
            <col key={c.id} className={c.id === "media" ? "w-12" : "w-8"} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-border text-[11px] text-muted-foreground">
            <th scope="col" className="py-2 pl-2 text-center font-semibold">
              #
            </th>
            <th scope="col" className="py-2 pl-1 text-left font-semibold">
              {tr("Goleiro")}
            </th>
            {COLUNAS_GOLEIRO.map((c) => {
              const ativa = ordem === c.id;
              return (
                <th
                  key={c.id}
                  scope="col"
                  aria-sort={
                    ativa ? (MENOS_E_MELHOR.includes(c.id) ? "ascending" : "descending") : "none"
                  }
                  className={cn("p-0", ativa && "bg-mint-soft")}
                >
                  <button
                    type="button"
                    aria-label={tr("Ordenar por {{nome}}", { nome: tr(c.nome) })}
                    onClick={() => onOrdenar(c.id)}
                    className={cn(
                      "flex w-full flex-col items-center py-1.5 font-bold",
                      ativa ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {tr(c.sigla)}
                    <ChevronDown className={cn("size-3", ativa ? "opacity-100" : "opacity-0")} />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {ordenadas.map((l, i) => {
            const eu = !!userId && l.user_id === userId;
            return (
              <tr
                key={l.member_id}
                className={cn(eu && "bg-mint-soft/60", l.poucosJogos && "opacity-60")}
              >
                <td className="py-2.5 pl-2 text-center">
                  {l.poucosJogos ? (
                    <span className="block text-xs font-bold text-muted-foreground">–</span>
                  ) : i === 0 ? (
                    <Crown className="mx-auto size-4 text-tier-ouro" aria-label="1º" />
                  ) : (
                    <span className="block text-xs font-bold text-muted-foreground">{i + 1}</span>
                  )}
                </td>
                <td className="py-2.5 pr-1 pl-1">
                  {l.user_id ? (
                    <Link
                      to="/jogador/$id"
                      params={{ id: l.user_id }}
                      className={cn(
                        "block truncate text-foreground",
                        eu ? "font-extrabold" : "font-semibold",
                      )}
                    >
                      {l.nome}
                    </Link>
                  ) : (
                    <span className="block truncate font-semibold text-foreground">{l.nome}</span>
                  )}
                  {l.poucosJogos && (
                    <span className="block text-[10px] text-muted-foreground">
                      {tr("poucos jogos")}
                    </span>
                  )}
                </td>
                {COLUNAS_GOLEIRO.map((c) => (
                  <td
                    key={c.id}
                    className={cn(
                      "py-2.5 text-center tabular-nums",
                      ordem === c.id
                        ? "bg-mint-soft font-extrabold text-primary"
                        : "text-foreground/80",
                    )}
                  >
                    {valorDoGoleiro(l, c.id)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
        {tr("{{COLUNAS_GOLEIRO}}. Média: menor é melhor.", {
          COLUNAS_GOLEIRO: COLUNAS_GOLEIRO.map((c) => `${tr(c.sigla)} ${tr(c.nome)}`).join(" · "),
        })}
        {naDisputa < linhas.length &&
          tr(" Quem jogou menos que metade das peladas do período fica fora da disputa.")}{" "}
        {tr("Jogo com revezamento no gol não conta pra ninguém. Toque numa coluna pra ordenar.")}
      </p>
    </div>
  );
}
