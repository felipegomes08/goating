import { idiomaAtual } from "@/lib/idioma";

/** Datas, horas e números no idioma do app. Em português tudo sai igual a "pt-BR". */

/** Código pro Intl. Inglês e espanhol seguem a região do aparelho ("en-US" põe o mês na frente). */
export function localeAtual() {
  const idioma = idiomaAtual();
  if (idioma === "pt") return "pt-BR";
  const doAparelho = navigator.languages?.find((l) => l.toLowerCase().startsWith(idioma));
  return doAparelho ?? (idioma === "en" ? "en-GB" : "es");
}

/** Número com uma casa: "8,5". */
export const umaCasa = (n: number) =>
  idiomaAtual() === "pt"
    ? n.toFixed(1).replace(".", ",")
    : n.toLocaleString(localeAtual(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const E = { pt: " e ", en: " and ", es: " y " };

/** "João e Pedro" */
export const juntarNomes = (nomes: string[]) => nomes.join(E[idiomaAtual()]);

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Mês curto: "out". */
export const mesCurto = (dia: Date) =>
  idiomaAtual() === "pt"
    ? MESES[dia.getMonth()]!
    : dia.toLocaleDateString(localeAtual(), { month: "short" }).replace(".", "");

/** Dia da semana curto: "qui". */
export const diaDaSemana = (dia: Date) =>
  idiomaAtual() === "pt"
    ? SEMANA[dia.getDay()]!
    : dia.toLocaleDateString(localeAtual(), { weekday: "short" }).replace(".", "");

/** Dia curto com a data: "qui, 30/10". */
export function diaCurto(dia: Date) {
  if (idiomaAtual() !== "pt") {
    return dia.toLocaleDateString(localeAtual(), {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }
  return `${diaDaSemana(dia)}, ${String(dia.getDate()).padStart(2, "0")}/${String(dia.getMonth() + 1).padStart(2, "0")}`;
}
