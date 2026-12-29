// Gera as cidades de fora do Brasil (public/cidades/XX.json) e a lista de países
// (src/lib/paises.ts) a partir dos arquivos do GeoNames (https://www.geonames.org, CC BY 4.0).
//
// Uso: node scripts/gerar-cidades.mjs <pasta com cities1000.txt, admin1CodesASCII.txt e countryInfo.txt>
//
// ATENÇÃO: o texto "Cidade - País" fica gravado no banco e é comparado inteiro (feed, rankings).
// Rodar de novo com dados mais novos pode mudar o nome de uma cidade e separar quem já está nela:
// se precisar, compare antes com o que está em uso.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const pasta = process.argv[2];
if (!pasta) throw new Error("Passe a pasta com os arquivos do GeoNames.");
const linhas = (arquivo) =>
  readFileSync(join(pasta, arquivo), "utf8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.replace(/\r$/, "").split("\t"));

/** Nome em português das cidades mais conhecidas (o GeoNames usa o nome em inglês). */
const EM_PORTUGUES = {
  PT: { Lisbon: "Lisboa" },
  ES: { Seville: "Sevilha", Zaragoza: "Saragoça", "A Coruña": "Corunha" },
  GB: { London: "Londres", Edinburgh: "Edimburgo" },
  FR: { Lyon: "Lyon", Marseille: "Marselha", Strasbourg: "Estrasburgo", Bordeaux: "Bordéus" },
  IT: {
    Rome: "Roma",
    Milan: "Milão",
    Naples: "Nápoles",
    Turin: "Turim",
    Florence: "Florença",
    Venice: "Veneza",
    Genoa: "Gênova",
    Bologna: "Bolonha",
    Padova: "Pádua",
  },
  DE: {
    Berlin: "Berlim",
    Munich: "Munique",
    Köln: "Colônia",
    Hamburg: "Hamburgo",
    "Frankfurt am Main": "Frankfurt",
    Nürnberg: "Nuremberg",
  },
  CH: { Zürich: "Zurique", Genève: "Genebra", Geneva: "Genebra", Bern: "Berna", Basel: "Basileia" },
  BE: { Brussels: "Bruxelas", Antwerpen: "Antuérpia" },
  NL: { Amsterdam: "Amsterdã", Rotterdam: "Roterdã", "The Hague": "Haia" },
  LU: { Luxembourg: "Luxemburgo" },
  AT: { Vienna: "Viena" },
  IE: { Dublin: "Dublin" },
  DK: { Copenhagen: "Copenhague" },
  SE: { Stockholm: "Estocolmo" },
  FI: { Helsinki: "Helsinque" },
  PL: { Warsaw: "Varsóvia", Kraków: "Cracóvia" },
  CZ: { Prague: "Praga" },
  HU: { Budapest: "Budapeste" },
  RO: { Bucharest: "Bucareste" },
  GR: { Athens: "Atenas" },
  RU: { Moscow: "Moscou", "Saint Petersburg": "São Petersburgo" },
  UA: { Kyiv: "Kiev" },
  TR: { Istanbul: "Istambul", Ankara: "Ancara" },
  US: { "New York City": "Nova York", Philadelphia: "Filadélfia" },
  MX: { "Mexico City": "Cidade do México" },
  CU: { Havana: "Havana" },
  UY: { Montevideo: "Montevidéu" },
  PY: { Asunción: "Assunção" },
  CO: { Bogotá: "Bogotá" },
  GT: { "Guatemala City": "Cidade da Guatemala" },
  PA: { Panamá: "Cidade do Panamá", Panama: "Cidade do Panamá" },
  ZA: { "Cape Town": "Cidade do Cabo", Johannesburg: "Joanesburgo" },
  EG: { Cairo: "Cairo", Alexandria: "Alexandria" },
  MA: { Marrakesh: "Marraquexe" },
  JP: { Tokyo: "Tóquio", Kyoto: "Quioto" },
  CN: { Beijing: "Pequim", Shanghai: "Xangai" },
  KR: { Seoul: "Seul" },
  SG: { Singapore: "Singapura" },
  AE: { "Abu Dhabi": "Abu Dhabi" },
  IL: { Jerusalem: "Jerusalém" },
  IN: { "New Delhi": "Nova Délhi", Delhi: "Délhi" },
};

/** Países que ficam no começo da lista. */
const PRIMEIROS = [
  "BR",
  "PT",
  "US",
  "AR",
  "UY",
  "PY",
  "CL",
  "ES",
  "IT",
  "FR",
  "GB",
  "IE",
  "DE",
  "JP",
];
// bairro, lugar histórico, abandonado ou destruído não é cidade
const FORA = new Set(["PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"]);

const simples = (t) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const nomes = new Intl.DisplayNames(["pt-BR"], { type: "region" });
const paises = linhas("countryInfo.txt")
  .filter((c) => !["AN", "CS"].includes(c[0]))
  .map((c) => ({
    codigo: c[0],
    nome: nomes.of(c[0]),
    moeda: c[10] || "USD",
    // alguns vêm como "+1-809 and 1-829": fica só o primeiro número
    ddi: (c[12] || "").replace(/^\+/, "").split(" ")[0].replace(/\D/g, ""),
  }));
const regioes = new Map(linhas("admin1CodesASCII.txt").map((l) => [l[0], l[1]]));

const porPais = new Map();
for (const c of linhas("cities1000.txt")) {
  const pais = c[8];
  if (pais === "BR" || FORA.has(c[7])) continue;
  if (!porPais.has(pais)) porPais.set(pais, []);
  porPais.get(pais).push({
    nome: EM_PORTUGUES[pais]?.[c[1]] ?? c[1].trim(),
    original: c[1].trim(),
    outros: c[3],
    regiao: regioes.get(`${pais}.${c[10]}`) ?? "",
    populacao: Number(c[14]) || 0,
    fuso: c[17],
  });
}

const destino = join(import.meta.dirname, "..", "public", "cidades");
rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });

let total = 0;
let caiu = 0;
const comCidade = new Set(["BR"]);
for (const pais of paises) {
  const lista = porPais.get(pais.codigo);
  if (!lista) continue;
  lista.sort((a, b) => b.populacao - a.populacao || a.nome.localeCompare(b.nome, "pt-BR"));
  const vezes = new Map();
  for (const c of lista) vezes.set(simples(c.nome), (vezes.get(simples(c.nome)) ?? 0) + 1);
  const fusos = [];
  const vistos = new Set();
  const cidades = [];
  for (const c of lista) {
    const nome = vezes.get(simples(c.nome)) > 1 && c.regiao ? `${c.nome}, ${c.regiao}` : c.nome;
    // mesmo nome na mesma região: fica a maior. E o banco aceita até 80 letras
    if (vistos.has(simples(nome)) || `${nome} - ${pais.nome}`.length > 80 || !c.fuso) {
      caiu += 1;
      continue;
    }
    vistos.add(simples(nome));
    if (!fusos.includes(c.fuso)) fusos.push(c.fuso);
    const linha = [nome, fusos.indexOf(c.fuso)];
    // outros nomes só pra busca ("Lisbon", "Londres"), nas cidades grandes
    const outros = new Set();
    if (c.original !== c.nome) outros.add(simples(c.original));
    if (c.populacao >= 500_000) {
      for (const o of c.outros.split(",")) {
        if (/^[\p{Script=Latin}\s'-]{3,30}$/u.test(o)) outros.add(simples(o));
      }
    }
    outros.delete(simples(nome));
    if (outros.size) linha.push([...outros].join("|"));
    cidades.push(linha);
  }
  if (!cidades.length) continue;
  comCidade.add(pais.codigo);
  total += cidades.length;
  writeFileSync(join(destino, `${pais.codigo}.json`), JSON.stringify({ fusos, cidades }));
}

const ordem = (p) => (PRIMEIROS.includes(p.codigo) ? PRIMEIROS.indexOf(p.codigo) : 999);
const finais = paises
  .filter((p) => comCidade.has(p.codigo))
  .sort((a, b) => ordem(a) - ordem(b) || a.nome.localeCompare(b.nome, "pt-BR"));
writeFileSync(
  join(import.meta.dirname, "..", "src", "lib", "paises.ts"),
  `// Gerado por scripts/gerar-cidades.mjs (dados do GeoNames, CC BY 4.0). Não edite à mão:
// o nome em português entra no texto da cidade que fica gravado no banco.

export type Pais = {
  /** ISO de duas letras */
  codigo: string;
  nome: string;
  /** ISO da moeda */
  moeda: string;
  /** código telefônico, só os dígitos */
  ddi: string;
};

/** Quantos do começo da lista são os mais usados (o resto vem em ordem alfabética). */
export const QUANTOS_PRIMEIROS = ${PRIMEIROS.length};

export const PAISES: Pais[] = [
${finais
  .map(
    (p) =>
      `  ${JSON.stringify(p)
        .replace(/"(codigo|nome|moeda|ddi)":/g, "$1: ")
        .replace(/,(?=\w+: )/g, ", ")
        .replace(/^{/, "{ ")
        .replace(/}$/, " }")},`,
  )
  .join("\n")}
];
`,
);
console.log({ paises: finais.length, cidades: total, repetidas: caiu });
