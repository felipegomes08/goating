import { localeAtual, umaCasa } from "@/lib/formato";
import { idiomaAtual, tr } from "@/lib/idioma";

/**
 * O banco grava os destaques escritos em português ("média 6,2 · 4 jogos", "outubro de 2026") e a
 * publicação guarda igual. Nos outros idiomas o texto é remontado aqui, na hora de mostrar.
 */

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "média 6,2 · 4 jogos" */
export function detalheDoDestaque(detalhe: string) {
  if (idiomaAtual() === "pt") return detalhe;
  return detalhe
    .split(" · ")
    .map((parte) => {
      const media = parte.match(/^média ([\d,]+)$/);
      if (media) return `${tr("média")} ${umaCasa(Number(media[1]!.replace(",", ".")))}`;
      const total = parte.match(/^(\d+) (.+)$/);
      return total ? `${total[1]} ${tr(total[2]!)}` : parte;
    })
    .join(" · ");
}

/** "outubro de 2026". Ano e nome de liga ficam como estão. */
export function periodoDoDestaque(tipo: string, titulo: string) {
  if (idiomaAtual() === "pt" || tipo !== "mes") return titulo;
  const [, mes, ano] = titulo.match(/^(\S+) de (\d{4})$/) ?? [];
  const indice = MESES.indexOf(mes ?? "");
  if (indice === -1) return titulo;
  return new Date(Number(ano), indice, 1).toLocaleDateString(localeAtual(), {
    month: "long",
    year: "numeric",
  });
}
