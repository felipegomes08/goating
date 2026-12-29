/**
 * Confere as traduções: `node scripts/conferir-idiomas.mjs`.
 *
 * Lista os textos que ainda não passam por `tr()`, os que não têm inglês ou espanhol, as
 * traduções com variáveis (`{{nome}}`) diferentes das do português e as que ninguém usa mais.
 * Sai com erro se faltar alguma coisa.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

/** Arquivos sem texto de tela, ou com o texto traduzido de outro jeito. */
const FORA = [
  "components/ui/",
  "integrations/",
  "idiomas/",
  "routeTree.gen.ts",
  "lib/idioma.ts",
  "lib/formato.ts",
  "lib/cidades.ts",
  "lib/paises.ts",
  "lib/placar/destaque-texto.ts",
  "lib/error-capture.ts",
  "lib/error-page.ts",
  "lib/lovable-error-reporting.ts",
  "server.ts",
  "start.ts",
  "routes/privacidade.tsx",
];

/** Textos que ficam em português de propósito: nomes de exemplo e o que é gravado no banco. */
const DE_PROPOSITO = JSON.parse(
  readFileSync(new URL("./conferir-idiomas-excecoes.json", import.meta.url), "utf8"),
);

const ATRIBUTOS_DE_TELA = new Set(["placeholder", "title", "alt", "label", "aria-label", "titulo"]);

const arquivos = readdirSync("src", { recursive: true })
  .map((f) => String(f).replaceAll("\\", "/"))
  .filter((f) => /\.tsx?$/.test(f) && !FORA.some((x) => f.startsWith(x)));

const chaves = new Map();
const soltos = [];

/** Português na cara: tem acento, ou é frase começando com maiúscula e com espaço. */
const pareceTexto = (t) =>
  /[À-ÖØ-öø-ÿ]/.test(t) || /^[A-Z][a-z]+ [a-z]+/.test(t) || /^[A-Z][a-z]+ [a-z]+.*[.!?]$/.test(t);

function chavesDe(no, achar) {
  if (ts.isStringLiteralLike(no)) achar(no);
  else if (ts.isConditionalExpression(no)) {
    chavesDe(no.whenTrue, achar);
    chavesDe(no.whenFalse, achar);
  } else if (ts.isBinaryExpression(no)) {
    chavesDe(no.left, achar);
    chavesDe(no.right, achar);
  } else if (ts.isParenthesizedExpression(no)) chavesDe(no.expression, achar);
}

let tudo = "";
for (const arquivo of arquivos) {
  const codigo = readFileSync(join("src", arquivo), "utf8");
  tudo += codigo;
  const fonte = ts.createSourceFile(arquivo, codigo, ts.ScriptTarget.Latest, true);
  const jaTem = new Set();
  const onde = (no) => `${arquivo}:${fonte.getLineAndCharacterOfPosition(no.getStart()).line + 1}`;

  const andar = (no) => {
    if (ts.isImportDeclaration(no) || ts.isTypeNode(no)) return;
    if (ts.isCallExpression(no)) {
      const nome = no.expression.getText();
      if (nome === "tr" && no.arguments[0]) {
        chavesDe(no.arguments[0], (t) => {
          jaTem.add(t);
          if (!chaves.has(t.text)) chaves.set(t.text, onde(t));
        });
      }
      if (/^console\.|\.select$|^cn$/.test(nome)) return;
    }
    if (ts.isJsxAttribute(no) && ["className", "d", "viewBox"].includes(no.name.getText())) return;
    // descrições da página pro Google: ficam em português, como o HTML que o servidor manda
    if (ts.isPropertyAssignment(no) && no.name.getText() === "content") return;
    if (ts.isJsxText(no) && /\p{L}{2}/u.test(no.text)) soltos.push([onde(no), no.text.trim()]);
    if (ts.isStringLiteralLike(no) && !jaTem.has(no)) {
      const atributo = ts.isJsxAttribute(no.parent) ? no.parent.name.getText() : null;
      const deTela = atributo && ATRIBUTOS_DE_TELA.has(atributo) && /\p{L}{2}/u.test(no.text);
      if (deTela) soltos.push([onde(no), no.text]);
      else if (pareceTexto(no.text)) {
        // lista fixa: o texto passa por `tr()` na hora de mostrar, então só precisa da tradução
        if (!chaves.has(no.text)) chaves.set(no.text, onde(no));
      }
    }
    if (ts.isTemplateExpression(no)) {
      const partes = [no.head.text, ...no.templateSpans.map((s) => s.literal.text)];
      if (
        partes.some((p) => /[À-ÖØ-öø-ÿ]|\p{L}{3,} \p{L}{2,}/u.test(p)) &&
        !/oklch|px |gradient/.test(partes.join(""))
      )
        soltos.push([onde(no), partes.join("…")]);
    }
    ts.forEachChild(no, andar);
  };
  andar(fonte);
}

const problemas = [];
const ignorar = new Set(DE_PROPOSITO);
for (const [onde, texto] of soltos)
  if (!ignorar.has(texto)) problemas.push(`fora do tr()  ${onde}  ${JSON.stringify(texto)}`);

const migracoes = readdirSync("supabase/migrations")
  .map((f) => readFileSync(join("supabase/migrations", f), "utf8"))
  .join("\n")
  .replaceAll("''", "'");

const variaveis = (t) => (t.match(/\{\{\w+\}\}|\$1/g) ?? []).sort().join();
for (const idioma of ["en", "es"]) {
  const dicionario = JSON.parse(readFileSync(`src/idiomas/${idioma}.json`, "utf8"));
  for (const [texto, onde] of chaves)
    if (!(texto in dicionario) && !ignorar.has(texto) && /\p{L}/u.test(texto))
      problemas.push(`sem ${idioma}  ${onde}  ${JSON.stringify(texto)}`);
  for (const [texto, traducao] of Object.entries(dicionario)) {
    if (variaveis(texto) !== variaveis(traducao))
      problemas.push(`variáveis ${idioma}  ${JSON.stringify(texto)} → ${JSON.stringify(traducao)}`);
    const noBanco = texto.replace(/\{\{\w+\}\}/g, "%");
    const usado =
      chaves.has(texto) || tudo.includes(JSON.stringify(texto)) || migracoes.includes(noBanco);
    if (!usado && idioma === "en") problemas.push(`ninguém usa  ${JSON.stringify(texto)}`);
  }
}

console.log(problemas.join("\n"));
console.log(`${chaves.size} textos, ${problemas.length} pendências`);
process.exit(problemas.length ? 1 : 0);
