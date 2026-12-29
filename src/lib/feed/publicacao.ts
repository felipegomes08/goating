import { capaPorId, type CapaId } from "@/lib/capas";
import { gerarDestaque, type DadosDoDestaque } from "@/lib/placar/cartao-destaque";
import { gerarCartaoMvp, type DadosDoMvp } from "@/lib/placar/cartao-mvp";
import { gerarCartao, type DadosDoCartao } from "@/lib/placar/cartao-perfil";
import { gerarPoster, type DadosDoPoster } from "@/lib/placar/poster";
import { tr } from "@/lib/idioma";

/**
 * O que dá pra compartilhar no feed. O banco guarda só esses dados (sem foto nem imagem):
 * a arte é desenhada na hora, no celular de quem vê, com os mesmos geradores do compartilhar.
 */
export type TipoDePublicacao = "resumo_pelada" | "mvp" | "cartinha" | "destaque";
export type FormatoDePublicacao = "post" | "story";
export type Visibilidade = "seguidores" | "todos";
export type TipoDeReacao = "fogo" | "gelo" | "surpreso" | "like";

export const REACOES: { tipo: TipoDeReacao; emoji: string; nome: string }[] = [
  { tipo: "fogo", emoji: "🔥", nome: "Fogo" },
  { tipo: "gelo", emoji: "🧊", nome: "Gelado" },
  { tipo: "surpreso", emoji: "😮", nome: "Surpreso" },
  { tipo: "like", emoji: "👍", nome: "Like" },
];

export type DadosDoDestaqueNoFeed = Omit<DadosDoDestaque, "vencedores"> & {
  vencedores: { nome: string; userId: string | null }[];
};

export type DadosPorTipo = {
  resumo_pelada: Omit<DadosDoPoster, "foto">;
  mvp: Omit<DadosDoMvp, "fotoUrl">;
  /** `capa` aqui é o id da capa Premium (o endereço da imagem muda a cada versão do app) */
  cartinha: Omit<DadosDoCartao, "fotoUrl">;
  destaque: DadosDoDestaqueNoFeed;
};

/** O que a tela manda pra publicar (o banco confere se a pessoa pode compartilhar isso). */
export type PublicacaoNova = {
  [T in TipoDePublicacao]: { tipo: T; ref: string; dados: DadosPorTipo[T] };
}[TipoDePublicacao];

export const NOME_DO_TIPO: Record<TipoDePublicacao, string> = {
  resumo_pelada: "Resumo da pelada",
  mvp: "MVP da pelada",
  cartinha: "Cartinha",
  destaque: "Destaque",
};

/** Tira o que não precisa ir pro banco (fotos, que mudam e são assinadas na hora). */
export function semFotos<T extends PublicacaoNova>(p: T): T {
  const dados = { ...(p.dados as Record<string, unknown>) };
  delete dados["foto"];
  delete dados["fotoUrl"];
  return { ...p, dados } as T;
}

/**
 * Desenha a arte de uma publicação. `fotoDe` devolve a foto (já assinada) de um usuário;
 * `autorId` é quem publicou (no MVP e na cartinha, a foto é a dele).
 */
export function gerarArteDaPublicacao(
  p: PublicacaoNova,
  autorId: string,
  fotoDe: (userId: string | null) => string | null,
): Promise<Blob> {
  switch (p.tipo) {
    case "resumo_pelada":
      return gerarPoster({ ...p.dados, foto: null });
    case "mvp":
      return gerarCartaoMvp({ ...p.dados, fotoUrl: fotoDe(autorId) });
    case "cartinha":
      return gerarCartao({
        ...p.dados,
        capa: capaPorId(p.dados.capa as CapaId | null)?.imagem ?? null,
        fotoUrl: fotoDe(autorId),
      });
    case "destaque":
      return gerarDestaque({
        ...p.dados,
        vencedores: p.dados.vencedores.map((v) => ({ nome: v.nome, fotoUrl: fotoDe(v.userId) })),
      });
  }
}

/** Quem aparece com foto na arte (pra assinar as fotos antes de desenhar). */
export function usuariosDaArte(p: PublicacaoNova, autorId: string): string[] {
  if (p.tipo === "destaque") {
    return p.dados.vencedores.flatMap((v) => (v.userId ? [v.userId] : []));
  }
  return p.tipo === "resumo_pelada" ? [] : [autorId];
}

export const nomeDoArquivo = (p: PublicacaoNova) => `goating-${p.tipo.replace("_", "-")}.png`;

/** "agora", "há 5 min", "há 3 h", "há 2 dias" */
export function haQuanto(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return tr("agora");
  if (min < 60) return tr("há {{min}} min", { min });
  const horas = Math.round(min / 60);
  if (horas < 24) return tr("há {{horas}} h", { horas });
  const dias = Math.round(horas / 24);
  return tr("há {{dias}} {{dia}}", { dias, dia: dias === 1 ? tr("dia") : tr("dias") });
}
