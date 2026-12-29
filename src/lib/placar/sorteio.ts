import { tr } from "@/lib/idioma";
/**
 * Sorteio equilibrado dos times.
 *
 * Cada divisão recebe um "custo" (quanto mais baixo, mais justa) que olha:
 *   - a média de força dos jogadores de linha de cada time (o mais importante);
 *   - a média geral, com o goleiro;
 *   - goleiros espalhados (um por time quando dá);
 *   - defensores, meias e atacantes espalhados;
 *   - craques e os mais fracos espalhados (dois craques não caem juntos).
 * O sorteio parte de várias divisões aleatórias, melhora cada uma trocando jogadores entre os
 * times e no fim escolhe, ao acaso, uma das divisões mais justas encontradas: cada sorteio sai
 * diferente, mas sempre perto da melhor divisão possível.
 */

export const POSICOES = ["GOL", "ZAG", "LAT", "VOL", "MEI", "ATA"] as const;
export const ESTRELAS_PADRAO = 3;

/** `estrelas` é a força do jogador na escala de 1 a 5 (ver `forcaDoJogador`). */
export type Sorteavel = { id: string; estrelas: number; posicao: string | null };

/** No que o equilíbrio dos times se baseia. */
export type BaseDoSorteio = "estrelas" | "overall";

/**
 * Força do jogador na escala das estrelas (1 a 5). No modo overall, cada 20 pontos
 * valem uma estrela; quem ainda não tem overall liberado entra pelas estrelas.
 */
export function forcaDoJogador(
  jogador: { estrelas: number; overall: number | null },
  base: BaseDoSorteio,
) {
  return base === "overall" && jogador.overall !== null ? jogador.overall / 20 : jogador.estrelas;
}

/** Overall do Goating (0–100) vira estrelas (1–5). Sem avaliação = padrão. */
export function estrelasDoOverall(overall: number | string | null | undefined, avaliacoes = 1) {
  const n = Number(overall);
  if (!avaliacoes || !Number.isFinite(n) || n <= 0) return null;
  return Math.min(5, Math.max(1, Math.round(n / 20)));
}

/**
 * Goleiros fixos: não entram em time e pegam pra todo mundo. A escolha do organizador vale;
 * sem escolha (nulo), liga sozinho com 3 times ou mais e menos goleiros que times (3 times com
 * 2 goleiros, o caso clássico). Com 2 times fica como sempre: goleiro sorteado num time.
 */
export function goleirosFixosLigados(
  escolha: boolean | null | undefined,
  numTimes: number,
  goleiros: number,
) {
  if (escolha !== null && escolha !== undefined) return escolha && goleiros > 0;
  return numTimes >= 3 && goleiros > 0 && goleiros < numTimes;
}

/** Setores do campo: zagueiro e lateral defendem, volante e meia armam. */
export type Setor = "GOL" | "DEF" | "MEIO" | "ATA";
export const SETORES_DE_LINHA = ["DEF", "MEIO", "ATA"] as const;

export function setorDaPosicao(posicao: string | null | undefined): Setor | null {
  switch (posicao) {
    case "GOL":
      return "GOL";
    case "ZAG":
    case "LAT":
      return "DEF";
    case "VOL":
    case "MEI":
      return "MEIO";
    case "ATA":
      return "ATA";
    default:
      return null;
  }
}

function embaralhar<T>(lista: T[]) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j]!, copia[i]!];
  }
  return copia;
}

const agora = () =>
  typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();

// ------------------------------------------------------------------ custo de uma divisão

/** O que não muda entre as divisões de um mesmo elenco. */
type Elenco = {
  numTimes: number;
  forca: number[];
  setor: (Setor | null)[];
  craque: boolean[];
  fraco: boolean[];
  /** total de cada coisa no elenco (pra saber o quanto dá pra espalhar) */
  totais: { GOL: number; DEF: number; MEIO: number; ATA: number; craques: number; fracos: number };
};

function montarElenco(jogadores: Sorteavel[], numTimes: number): Elenco {
  const forca = jogadores.map((j) => j.estrelas);
  const setor = jogadores.map((j) => setorDaPosicao(j.posicao));
  const n = forca.length;
  const desc = [...forca].sort((a, b) => b - a);
  const mediana = n ? desc[Math.floor((n - 1) / 2)]! : 0;
  const fatia = Math.max(1, Math.round(n * 0.2));
  // os 20% mais fortes (acima da mediana) e os 20% mais fracos (abaixo dela)
  const limiarAlto = desc[fatia - 1] ?? Infinity;
  const limiarBaixo = desc[n - fatia] ?? -Infinity;
  const craque = forca.map((f) => f >= limiarAlto && f > mediana);
  const fraco = forca.map((f) => f <= limiarBaixo && f < mediana);
  const conta = (s: Setor) => setor.filter((x) => x === s).length;
  return {
    numTimes,
    forca,
    setor,
    craque,
    fraco,
    totais: {
      GOL: conta("GOL"),
      DEF: conta("DEF"),
      MEIO: conta("MEIO"),
      ATA: conta("ATA"),
      craques: craque.filter(Boolean).length,
      fracos: fraco.filter(Boolean).length,
    },
  };
}

const amplitude = (valores: number[]) =>
  valores.length ? Math.max(...valores) - Math.min(...valores) : 0;

/** Quanto a distribuição de algo passa do inevitável (se não divide certinho, 1 de diferença é ok). */
function excesso(porTime: number[], total: number, numTimes: number) {
  return Math.max(0, amplitude(porTime) - (total % numTimes === 0 ? 0 : 1));
}

type Medidas = {
  qtd: number[];
  media: number[];
  mediaLinha: number[];
  /** força do goleiro de cada time, ou null */
  goleiro: (number | null)[];
  porSetor: Record<"DEF" | "MEIO" | "ATA", number[]>;
  goleiros: number[];
  craques: number[];
  fracos: number[];
};

/** `time[i]` = índice do time do jogador i. */
function medir(time: number[], e: Elenco): Medidas {
  const k = e.numTimes;
  const zeros = () => new Array<number>(k).fill(0);
  const qtd = zeros();
  const soma = zeros();
  const goleiros = zeros();
  const craques = zeros();
  const fracos = zeros();
  const porSetor = { DEF: zeros(), MEIO: zeros(), ATA: zeros() };
  // o goleiro do time é o goleiro mais forte dele; os outros jogam na linha
  const golIdx = new Array<number>(k).fill(-1);

  for (let i = 0; i < time.length; i++) {
    const t = time[i]!;
    const f = e.forca[i]!;
    qtd[t]!++;
    soma[t]! += f;
    if (e.craque[i]) craques[t]!++;
    if (e.fraco[i]) fracos[t]!++;
    const s = e.setor[i];
    if (s === "GOL") {
      goleiros[t]!++;
      if (golIdx[t] === -1 || f > e.forca[golIdx[t]!]!) golIdx[t] = i;
    } else if (s) {
      porSetor[s][t]!++;
    }
  }

  const goleiro = golIdx.map((i) => (i === -1 ? null : e.forca[i]!));
  const media = qtd.map((q, t) => (q ? soma[t]! / q : 0));
  const mediaLinha = qtd.map((q, t) => {
    const linha = q - (goleiro[t] === null ? 0 : 1);
    return linha > 0 ? (soma[t]! - (goleiro[t] ?? 0)) / linha : 0;
  });
  return { qtd, media, mediaLinha, goleiro, porSetor, goleiros, craques, fracos };
}

function custoDasMedidas(m: Medidas, e: Elenco) {
  const k = e.numTimes;
  const comGente = (lista: number[]) => lista.filter((_, t) => m.qtd[t]! > 0);
  const gols = m.goleiro.filter((g): g is number => g !== null);
  const total = m.qtd.reduce((s, q) => s + q, 0);
  return (
    // no sorteio os times saem do mesmo tamanho (±1); mexendo à mão, pode desequilibrar
    3 * excesso(m.qtd, total, k) +
    3 * amplitude(comGente(m.mediaLinha)) +
    1.5 * amplitude(comGente(m.media)) +
    (gols.length === k ? 0.5 * amplitude(gols) : 0) +
    5 * excesso(m.goleiros, e.totais.GOL, k) +
    1.5 * excesso(m.porSetor.DEF, e.totais.DEF, k) +
    1.5 * excesso(m.porSetor.MEIO, e.totais.MEIO, k) +
    1.5 * excesso(m.porSetor.ATA, e.totais.ATA, k) +
    2 * excesso(m.craques, e.totais.craques, k) +
    1 * excesso(m.fracos, e.totais.fracos, k)
  );
}

const custo = (time: number[], e: Elenco) => custoDasMedidas(medir(time, e), e);

// ------------------------------------------------------------------ busca

/** Divisão inicial: em cobra (1-2-2-1), goleiros primeiro, depois por setor e força. */
function emCobra(e: Elenco): number[] {
  const n = e.forca.length;
  const ordemDoSetor = (s: Setor | null) => (s ? ["GOL", "DEF", "MEIO", "ATA"].indexOf(s) : 4);
  const ordem = embaralhar([...Array(n).keys()]).sort(
    (a, b) => ordemDoSetor(e.setor[a]!) - ordemDoSetor(e.setor[b]!) || e.forca[b]! - e.forca[a]!,
  );
  const times = embaralhar([...Array(e.numTimes).keys()]);
  const time = new Array<number>(n).fill(0);
  ordem.forEach((jogador, pos) => {
    const volta = Math.floor(pos / e.numTimes);
    const passo = pos % e.numTimes;
    time[jogador] = times[volta % 2 === 0 ? passo : e.numTimes - 1 - passo]!;
  });
  return time;
}

/** Divisão inicial ao acaso, com os times do mesmo tamanho (±1). */
function aoAcaso(e: Elenco): number[] {
  const n = e.forca.length;
  const time = new Array<number>(n).fill(0);
  embaralhar([...Array(n).keys()]).forEach((jogador, pos) => {
    time[jogador] = pos % e.numTimes;
  });
  return time;
}

/** Melhora a divisão trocando dois jogadores de time, ou passando um pro time com um a menos. */
function melhorar(time: number[], e: Elenco) {
  const n = time.length;
  const qtd = new Array<number>(e.numTimes).fill(0);
  for (const t of time) qtd[t]!++;
  let atual = custo(time, e);

  for (let rodada = 0; rodada < 40; rodada++) {
    let melhorou = false;
    const ordem = embaralhar([...Array(n).keys()]);
    for (const a of ordem) {
      for (const b of ordem) {
        if (time[a] === time[b]) continue;
        const ta = time[a]!;
        const tb = time[b]!;
        time[a] = tb;
        time[b] = ta;
        const novo = custo(time, e);
        if (novo < atual - 1e-9) {
          atual = novo;
          melhorou = true;
        } else {
          time[a] = ta;
          time[b] = tb;
        }
      }
      // passar o jogador pra um time com um a menos (mantém a diferença de tamanho em 1)
      for (let t = 0; t < e.numTimes; t++) {
        const de = time[a]!;
        if (t === de || qtd[de]! - qtd[t]! !== 1) continue;
        time[a] = t;
        const novo = custo(time, e);
        if (novo < atual - 1e-9) {
          atual = novo;
          qtd[de]!--;
          qtd[t]!++;
          melhorou = true;
        } else {
          time[a] = de;
        }
      }
    }
    if (!melhorou) break;
  }
  return atual;
}

/** Mesma divisão de antes, não importa a ordem dos times nem dos jogadores. */
function assinatura(times: string[][]) {
  return times
    .map((t) => [...t].sort().join(","))
    .sort()
    .join("|");
}

function paraIds(time: number[], jogadores: Sorteavel[], numTimes: number) {
  const times = Array.from({ length: numTimes }, () => [] as string[]);
  time.forEach((t, i) => times[t]!.push(jogadores[i]!.id));
  return times;
}

/** Diferença de custo que ainda conta como "tão justo quanto o melhor". */
const FOLGA = 0.15;

/**
 * Devolve os ids de cada time. Passando `anterior`, garante uma divisão diferente
 * (é o "sortear de novo").
 */
export function sortearTimes(
  jogadores: Sorteavel[],
  numTimes: number,
  anterior?: string[][],
): string[][] {
  if (numTimes <= 1 || jogadores.length === 0) {
    return [jogadores.map((j) => j.id), ...Array.from({ length: numTimes - 1 }, () => [])];
  }
  const e = montarElenco(jogadores, numTimes);
  const evitar = anterior ? assinatura(anterior) : null;
  const achadas = new Map<string, { times: string[][]; custo: number }>();

  const inicio = agora();
  for (let tentativa = 0; tentativa < 80; tentativa++) {
    if (tentativa >= 12 && agora() - inicio > 45) break;
    const time = tentativa % 2 === 0 ? emCobra(e) : aoAcaso(e);
    const c = melhorar(time, e);
    const times = paraIds(time, jogadores, numTimes);
    const chave = assinatura(times);
    if (!achadas.has(chave)) achadas.set(chave, { times, custo: c });
  }

  const todas = [...achadas.entries()].sort((a, b) => a[1].custo - b[1].custo);
  const melhor = todas[0]![1].custo;
  const novas = todas.filter(([chave]) => chave !== evitar);
  const justas = novas.filter(([, d]) => d.custo <= melhor + FOLGA);
  const escolha = justas.length
    ? justas[Math.floor(Math.random() * justas.length)]!
    : (novas[0] ?? todas[0]!);
  return escolha[1].times;
}

// ------------------------------------------------------------------ resumo pra tela

export type ResumoDoTime = {
  qtd: number;
  /** média de força de todo o time (com goleiro) */
  media: number;
  /** média de força dos jogadores de linha */
  mediaLinha: number;
  temGoleiro: boolean;
  porSetor: Record<"DEF" | "MEIO" | "ATA", number>;
  semPosicao: number;
};

export type FaixaDeEquilibrio = "otimo" | "bom" | "fraco";

export type Equilibrio = {
  /** 0 a 100 */
  nota: number;
  faixa: FaixaDeEquilibrio;
  rotulo: string;
  times: ResumoDoTime[];
};

export function notaDoCusto(c: number) {
  return Math.max(0, Math.min(100, Math.round(100 - c * 12)));
}

export function faixaDaNota(nota: number): { faixa: FaixaDeEquilibrio; rotulo: string } {
  if (nota >= 85) return { faixa: "otimo", rotulo: tr("Muito equilibrado") };
  if (nota >= 65) return { faixa: "bom", rotulo: tr("Equilibrado") };
  return { faixa: "fraco", rotulo: tr("Dá pra melhorar") };
}

/**
 * Mede uma divisão pronta (sorteada ou mexida à mão): médias, setores de cada time e a nota
 * de equilíbrio. Times vazios ficam de fora da nota.
 */
export function resumirTimes(times: Sorteavel[][]): Equilibrio {
  const comGente = times.filter((t) => t.length > 0);
  const jogadores = comGente.flat();
  const time = comGente.flatMap((t, i) => t.map(() => i));
  const resumoDe = (t: Sorteavel[]): ResumoDoTime => {
    const gols = t.filter((j) => setorDaPosicao(j.posicao) === "GOL");
    const goleiro = gols.length ? Math.max(...gols.map((j) => j.estrelas)) : null;
    const soma = t.reduce((s, j) => s + j.estrelas, 0);
    const linha = t.length - (goleiro === null ? 0 : 1);
    const conta = (s: Setor) => t.filter((j) => setorDaPosicao(j.posicao) === s).length;
    return {
      qtd: t.length,
      media: t.length ? soma / t.length : 0,
      mediaLinha: linha > 0 ? (soma - (goleiro ?? 0)) / linha : 0,
      temGoleiro: goleiro !== null,
      porSetor: { DEF: conta("DEF"), MEIO: conta("MEIO"), ATA: conta("ATA") },
      semPosicao: t.filter((j) => !setorDaPosicao(j.posicao)).length,
    };
  };
  const nota =
    comGente.length < 2 ? 100 : notaDoCusto(custo(time, montarElenco(jogadores, comGente.length)));
  return { nota, ...faixaDaNota(nota), times: times.map(resumoDe) };
}
