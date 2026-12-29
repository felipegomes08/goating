import type { QueryClient } from "@tanstack/react-query";
import { PAISES, type Pais } from "@/lib/paises";
import { enderecoDosArquivos } from "@/lib/site";

/**
 * Cidade é um texto só, comparado inteiro no feed e nos rankings:
 * - Brasil: "Fortaleza - CE" (lista do IBGE);
 * - fora: "Lisboa - Portugal" ou, com nome repetido no país, "Springfield, Illinois - Estados
 *   Unidos" (lista do GeoNames, em public/cidades, que traz o fuso de cada uma).
 */

export type Cidade = {
  /** o texto que fica gravado */
  label: string;
  /** nome sem acento e em minúsculas, com os outros nomes da cidade, pra busca */
  busca: string;
  fuso: string;
};

export const BRASIL = PAISES[0]!;
/** Toda pelada do Brasil segue o horário de Brasília (o banco também força isso). */
export const FUSO_DO_BRASIL = "America/Sao_Paulo";

const doMaiorNome = [...PAISES].sort((a, b) => b.nome.length - a.nome.length);

/** País de uma cidade gravada. Vazia, "—" ou com UF no fim: Brasil. */
export function paisDaCidade(cidade: string | null | undefined): Pais {
  const texto = cidade?.trim() ?? "";
  if (!texto || / - [A-Z]{2}$/.test(texto)) return BRASIL;
  return doMaiorNome.find((p) => texto.endsWith(` - ${p.nome}`)) ?? BRASIL;
}

export const paisPorCodigo = (codigo: string) => PAISES.find((p) => p.codigo === codigo) ?? BRASIL;

/** Bandeira do país em emoji, a partir das duas letras do código. */
export const bandeira = (codigo: string) =>
  String.fromCodePoint(...[...codigo].map((l) => 0x1f1a5 + l.charCodeAt(0)));

/** Sem acento e em minúsculas, pra comparar o que a pessoa digita. */
export const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

type MunicipioIBGE = {
  nome: string;
  microrregiao?: { mesorregiao?: { UF?: { sigla?: string } } };
};

async function carregarDoIBGE(): Promise<Cidade[]> {
  const resposta = await fetch("https://servicodados.ibge.gov.br/api/v1/localidades/municipios");
  if (!resposta.ok) throw new Error("Não deu pra carregar a lista de cidades do IBGE.");
  const dados = (await resposta.json()) as MunicipioIBGE[];
  const nomes = new Set(
    dados.map((m) => {
      const uf = m.microrregiao?.mesorregiao?.UF?.sigla;
      return uf ? `${m.nome} - ${uf}` : m.nome;
    }),
  );
  return [...nomes]
    .sort((a, b) => a.localeCompare(b, "pt-BR"))
    .map((label) => ({ label, busca: semAcento(label), fuso: FUSO_DO_BRASIL }));
}

/** Um arquivo de public/cidades: as maiores primeiro, com o fuso pelo índice. */
type ArquivoDeCidades = { fusos: string[]; cidades: [string, number, string?][] };

/** Cidades de um país. No Brasil em ordem alfabética; fora, das maiores pras menores. */
export async function carregarCidades(codigo: string): Promise<Cidade[]> {
  if (codigo === "BR") return carregarDoIBGE();
  const resposta = await fetch(`${enderecoDosArquivos()}/cidades/${codigo}.json`);
  if (!resposta.ok) throw new Error("Não deu pra carregar as cidades desse país.");
  const { fusos, cidades } = (await resposta.json()) as ArquivoDeCidades;
  const pais = paisPorCodigo(codigo);
  return cidades.map(([nome, fuso, outros]) => ({
    label: `${nome} - ${pais.nome}`,
    busca: outros ? `${semAcento(nome)}|${outros}` : semAcento(nome),
    fuso: fusos[fuso]!,
  }));
}

/** Opções da consulta das cidades: as telas e o salvar usam o mesmo cache. */
export const consultaDeCidades = (codigo: string) => ({
  queryKey: ["cidades", codigo],
  queryFn: () => carregarCidades(codigo),
  staleTime: Infinity,
  gcTime: Infinity,
});

/** Até 30 cidades que batem com a busca; as que começam com o texto vêm antes. */
export function filtrarCidades(cidades: Cidade[], termo: string) {
  const t = semAcento(termo);
  if (!t) return cidades.slice(0, 30);
  const comecam: Cidade[] = [];
  const contem: Cidade[] = [];
  for (const c of cidades) {
    if (c.busca.startsWith(t)) comecam.push(c);
    else if (c.busca.includes(t)) contem.push(c);
    if (comecam.length === 30) break;
  }
  return [...comecam, ...contem].slice(0, 30);
}

/** Fuso da cidade ("Europe/Lisbon"). Dá erro, com texto pra tela, se a lista não carregar. */
export async function fusoDaCidade(cache: QueryClient, cidade: string) {
  const { codigo } = paisDaCidade(cidade);
  if (codigo === "BR") return FUSO_DO_BRASIL;
  const falhou = "Não deu pra ver o fuso dessa cidade. Confere a internet e tenta de novo.";
  const cidades = await cache.fetchQuery(consultaDeCidades(codigo)).catch(() => {
    throw new Error(falhou);
  });
  const achada = cidades.find((c) => c.label === cidade.trim());
  if (!achada) throw new Error(falhou);
  return achada.fuso;
}
