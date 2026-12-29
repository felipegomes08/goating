// Confere as cidades geradas, o país de cada texto, o celular e o dinheiro.
// Uso: npx tsx scripts/testar-cidades.ts
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { lerCelular, montarCelular, mostrarCelular, problemaDoCelular } from "../src/lib/celular";
import { filtrarCidades, paisDaCidade, semAcento } from "../src/lib/cidades";
import { formatarDinheiro, moedaDaTurma, valorDoTexto } from "../src/lib/dinheiro";
import { PAISES } from "../src/lib/paises";

let total = 0;
for (const arquivo of readdirSync("public/cidades")) {
  const codigo = arquivo.slice(0, 2);
  const pais = PAISES.find((p) => p.codigo === codigo)!;
  const { fusos, cidades } = JSON.parse(readFileSync(`public/cidades/${arquivo}`, "utf8"));
  for (const f of fusos) new Intl.DateTimeFormat("pt-BR", { timeZone: f });
  const vistos = new Set<string>();
  for (const [nome, fuso] of cidades) {
    const label = `${nome} - ${pais.nome}`;
    assert(!vistos.has(label), `repetida: ${label}`);
    vistos.add(label);
    assert(label.length <= 80 && label === label.trim(), label);
    assert(fusos[fuso], label);
    total += 1;
  }
  // uma por país basta: a conta só olha o fim do texto
  assert.equal(paisDaCidade(`${cidades[0][0]} - ${pais.nome}`).codigo, codigo, codigo);
}
assert.equal(paisDaCidade("Fortaleza - CE").codigo, "BR");
assert.equal(paisDaCidade("—").codigo, "BR");
assert.equal(paisDaCidade(null).codigo, "BR");
assert.equal(paisDaCidade("Springfield, Illinois - Estados Unidos").codigo, "US");
assert.equal(paisDaCidade("Bissau - Guiné-Bissau").codigo, "GW");

const pt = JSON.parse(readFileSync("public/cidades/PT.json", "utf8"));
const lista = pt.cidades.map(([n, , o]: [string, number, string?]) => ({
  label: `${n} - Portugal`,
  busca: o ? `${semAcento(n)}|${o}` : semAcento(n),
  fuso: "",
}));
assert.equal(filtrarCidades(lista, "lisbo")[0]!.label, "Lisboa - Portugal");
assert.equal(filtrarCidades(lista, "Lisbon")[0]!.label, "Lisboa - Portugal");
assert.equal(filtrarCidades(lista, "evora")[0]!.label, "Évora - Portugal");

// celular: Brasil igual a antes
assert.equal(montarCelular("BR", "+55 (11) 98765-4321"), "11987654321");
assert.equal(mostrarCelular("11987654321"), "(11) 98765-4321");
assert.equal(problemaDoCelular("11987654321"), null);
assert.equal(problemaDoCelular("20987654321"), "Esse DDD não existe.");
assert.equal(problemaDoCelular(""), null);
assert.equal(montarCelular("PT", "912 345 678"), "+351912345678");
assert.equal(montarCelular("PT", "+351 912 345 678"), "+351912345678");
assert.deepEqual(lerCelular("+351912345678"), { pais: "PT", numero: "912345678" });
assert.equal(lerCelular(montarCelular("US", "(305) 555-0100")).pais, "US");
assert.equal(montarCelular("GB", "07700 900123"), "+447700900123");
assert.equal(montarCelular("AR", ""), "");
assert.ok(problemaDoCelular("+35191"));

// dinheiro
const limpo = (t: string) => t.replace(/\s/g, " ");
assert.equal(limpo(formatarDinheiro(1500)), "R$ 15,00");
assert.equal(valorDoTexto("R$ 15,00"), 1500);
assert.equal(valorDoTexto("5", "JPY"), 500);
for (const moeda of ["BRL", "EUR", "USD", "ARS", "JPY", "PYG", "CLP"]) {
  // o que o campo mostra volta igual quando é lido de novo
  assert.equal(valorDoTexto(formatarDinheiro(150000, moeda), moeda), 150000, moeda);
}
assert.equal(moedaDaTurma({ cidade: "Fortaleza - CE", moeda: null }), "BRL");
assert.equal(moedaDaTurma({ cidade: "Lisboa - Portugal", moeda: null }), "EUR");
assert.equal(moedaDaTurma({ cidade: "Lisboa - Portugal", moeda: "BRL" }), "BRL");
console.log(`ok: ${total} cidades`);
