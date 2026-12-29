import { PAISES } from "@/lib/paises";
import { paisDaCidade } from "@/lib/cidades";
import { localeAtual } from "@/lib/formato";

/**
 * Dinheiro guardado sempre em centésimos, em qualquer moeda: R$ 15,00 = 1500 e ¥ 1.500 = 150000.
 * Assim a conta é uma só, inclusive nas moedas que não têm centavos.
 */

/** Todas as moedas, em ordem alfabética do código. */
export const MOEDAS = [...new Set(PAISES.map((p) => p.moeda))].sort();

/** Casas depois da vírgula na moeda: 2 no real, 0 no iene e no guarani. */
function casasDaMoeda(moeda: string) {
  const { maximumFractionDigits } = new Intl.NumberFormat(localeAtual(), {
    style: "currency",
    currency: moeda,
  }).resolvedOptions();
  return Math.min(2, maximumFractionDigits ?? 2);
}

/** (1500, "BRL") vira "R$ 15,00". */
export function formatarDinheiro(valor: number, moeda = "BRL") {
  const casas = casasDaMoeda(moeda);
  return (valor / 100).toLocaleString(localeAtual(), {
    style: "currency",
    currency: moeda,
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
}

/** Lê o campo de valor: só os dígitos, preenchendo da direita ("1500" = R$ 15,00 ou ¥ 1.500). */
export function valorDoTexto(texto: string, moeda = "BRL") {
  const digitos = texto
    .replace(/\D/g, "")
    .replace(/^0+/, "")
    .slice(0, moeda === "BRL" ? 7 : 9);
  return digitos ? Number(digitos) * 10 ** (2 - casasDaMoeda(moeda)) : 0;
}

/** O que a cobrança aceita por pessoa (o banco confere os mesmos limites). */
export const valorAceito = (valor: number, moeda: string) =>
  valor >= 100 && valor <= (moeda === "BRL" ? 100_000 : 1_000_000_000);

/** Moeda da turma: a escolhida nas configurações ou a do país da cidade dela. */
export const moedaDaTurma = (turma: { moeda?: string | null; cidade?: string | null }) =>
  turma.moeda ?? paisDaCidade(turma.cidade).moeda;

/** "BRL · Real brasileiro", pra lista de moedas. */
export function nomeDaMoeda(moeda: string) {
  const nome = new Intl.DisplayNames([localeAtual()], { type: "currency" }).of(moeda) ?? moeda;
  return `${moeda} · ${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
}
