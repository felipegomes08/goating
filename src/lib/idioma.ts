/**
 * Idioma do app: português, inglês ou espanhol.
 *
 * O texto em português é a chave: `tr("Salvar")` devolve "Save" em inglês. Sem tradução, aparece
 * em português, nunca vazio. As traduções ficam em src/idiomas e só são baixadas quando usadas.
 * Texto em constante de módulo fica em português lá e passa pelo `tr` na hora de mostrar, porque
 * o módulo é lido antes de o idioma ser escolhido. `node scripts/conferir-idiomas.mjs` mostra o
 * que falta.
 *
 * No servidor o idioma é sempre português: a página chega em português e troca depois de abrir.
 */

export type Idioma = "pt" | "en" | "es";

export const IDIOMAS: { codigo: Idioma; nome: string }[] = [
  { codigo: "pt", nome: "Português" },
  { codigo: "en", nome: "English" },
  { codigo: "es", nome: "Español" },
];

/** Onde fica guardada a escolha feita no perfil. O script do <head> (em __root) lê a mesma chave. */
export const CHAVE_DO_IDIOMA = "goating-idioma";

let atual: Idioma = "pt";
let traducoes = new Map<string, string>();
const ouvintes = new Set<() => void>();

type Dado = string | number | null | undefined | false;

/**
 * Texto no idioma atual. `{{nome}}` vira o valor de `dados.nome`. Quando a mesma palavra tem duas
 * traduções, o sentido vai depois de "##" ("D##defesas") e não aparece na tela.
 */
export function tr(texto: string, dados?: Record<string, Dado>) {
  const traduzido = traducoes.get(texto) ?? texto.split("##")[0]!;
  if (!dados) return traduzido;
  return traduzido.replace(/\{\{(\w+)\}\}/g, (_, nome: string) => {
    const dado = dados[nome];
    return dado === null || dado === undefined || dado === false ? "" : String(dado);
  });
}

/** Erro do banco com um nome no meio: "Já tem uma lista rolando no chat (Fut de quinta). …" */
export function trErro(mensagem: string) {
  const nome = mensagem.match(/\((.+)\)/)?.[1];
  return nome ? tr(mensagem.replace(`(${nome})`, "({{nome}})"), { nome }) : tr(mensagem);
}

export const idiomaAtual = () => atual;

export function aoTrocarIdioma(avisar: () => void) {
  ouvintes.add(avisar);
  return () => {
    ouvintes.delete(avisar);
  };
}

const ehIdioma = (codigo: string | null | undefined): codigo is Idioma =>
  IDIOMAS.some((i) => i.codigo === codigo);

/** O escolhido no perfil ou o do aparelho. Aparelho em outro idioma abre em inglês. */
export function idiomaPreferido(): Idioma {
  try {
    const guardado = localStorage.getItem(CHAVE_DO_IDIOMA);
    if (ehIdioma(guardado)) return guardado;
  } catch {
    // navegador sem armazenamento: vale o do aparelho
  }
  // buscadores abrem a página em inglês, mas o site é indexado em português
  if (/bot|crawl|spider/i.test(navigator.userAgent)) return "pt";
  const doAparelho = navigator.language?.slice(0, 2).toLowerCase();
  if (!doAparelho) return "pt";
  return ehIdioma(doAparelho) ? doAparelho : "en";
}

const carregar: Record<
  Exclude<Idioma, "pt">,
  () => Promise<{ default: Record<string, string> }>
> = {
  en: () => import("@/idiomas/en.json"),
  es: () => import("@/idiomas/es.json"),
};

/** Troca o idioma na hora. Se as traduções não baixarem, fica como estava. */
export async function trocarIdioma(novo: Idioma, guardar = false) {
  const mudou = novo !== atual;
  if (mudou) {
    traducoes =
      novo === "pt" ? new Map() : new Map(Object.entries((await carregar[novo]()).default));
    atual = novo;
  }
  document.documentElement.lang = novo === "pt" ? "pt-BR" : novo;
  if (guardar) {
    try {
      localStorage.setItem(CHAVE_DO_IDIOMA, novo);
    } catch {
      // sem armazenamento a escolha vale até fechar
    }
  }
  if (mudou) ouvintes.forEach((avisar) => avisar());
}

/** Guarda a escolha da pessoa e troca. */
export const escolherIdioma = (novo: Idioma) => trocarIdioma(novo, true);
