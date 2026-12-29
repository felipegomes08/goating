import { PAISES } from "@/lib/paises";
import { tr } from "@/lib/idioma";

/**
 * Celular guardado sem máscara:
 * - Brasil: só os dígitos, DDD + 9 dígitos ("11987654321");
 * - fora: "+" com o código do país e o número ("+351912345678").
 */

/** DDDs que existem no Brasil. */
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43,
  44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77,
  79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

/** Só os dígitos, no máximo 11. Quem cola com "+55" na frente tem o 55 tirado. */
export function digitosDoCelular(texto: string) {
  let digitos = texto.replace(/\D/g, "");
  if (digitos.length > 11 && digitos.startsWith("55")) digitos = digitos.slice(2);
  return digitos.slice(0, 11);
}

/** Máscara enquanto digita: "(11) 98765-4321". */
export function formatarCelular(digitos: string) {
  const d = digitosDoCelular(digitos);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Separa um celular gravado em país e número. Código de mais de um país (+1): o primeiro da lista. */
export function lerCelular(celular: string): { pais: string; numero: string } {
  if (!celular.startsWith("+")) return { pais: "BR", numero: celular };
  const digitos = celular.slice(1);
  const pais = PAISES.filter((p) => p.ddi && p.codigo !== "BR" && digitos.startsWith(p.ddi)).sort(
    (a, b) => b.ddi.length - a.ddi.length,
  )[0];
  return pais
    ? { pais: pais.codigo, numero: digitos.slice(pais.ddi.length) }
    : { pais: "BR", numero: digitosDoCelular(digitos) };
}

/** Celular gravado do jeito que aparece na tela: "(11) 98765-4321" ou "+351 912345678". */
export function mostrarCelular(celular: string) {
  const { pais, numero } = lerCelular(celular);
  if (pais === "BR") return formatarCelular(numero);
  return `+${PAISES.find((p) => p.codigo === pais)!.ddi} ${numero}`;
}

/** Monta o texto que fica gravado. Número vazio = vazio (o campo é opcional). */
export function montarCelular(pais: string, texto: string) {
  if (pais === "BR") return digitosDoCelular(texto);
  const ddi = PAISES.find((p) => p.codigo === pais)?.ddi ?? "";
  let numero = texto.replace(/\D/g, "");
  // colou com o código do país na frente
  if (texto.trim().startsWith("+") && numero.startsWith(ddi)) numero = numero.slice(ddi.length);
  // o zero da ligação nacional não entra no número internacional
  numero = numero.replace(/^0+/, "").slice(0, 15 - ddi.length);
  return numero ? `+${ddi}${numero}` : "";
}

/** Devolve o motivo de não servir, ou null quando está vazio (é opcional) ou é válido. */
export function problemaDoCelular(celular: string) {
  if (celular.length === 0) return null;
  if (celular.startsWith("+")) {
    return lerCelular(celular).numero.length < 6 ? tr("Número curto demais.") : null;
  }
  if (celular.length < 11) return tr("Digite o DDD e os 9 dígitos do celular.");
  if (!DDDS.has(Number(celular.slice(0, 2)))) return tr("Esse DDD não existe.");
  if (celular[2] !== "9") return tr("Celular começa com 9 depois do DDD.");
  return null;
}
