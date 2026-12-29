import { useState } from "react";
import { toast } from "sonner";
import { usePublicar } from "@/hooks/use-publicacoes";
import type { FormatoDePublicacao, PublicacaoNova, Visibilidade } from "@/lib/feed/publicacao";
import { tr } from "@/lib/idioma";

export type EscolhaNoGoating = { story: boolean; feed: boolean; visibilidade: Visibilidade };

const CHAVE = "goating-tambem-no-goating";
const PADRAO: EscolhaNoGoating = { story: true, feed: true, visibilidade: "seguidores" };

function ler(): EscolhaNoGoating {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Partial<EscolhaNoGoating>;
    if (!salvo || typeof salvo !== "object") return PADRAO;
    return {
      story: salvo.story ?? PADRAO.story,
      feed: salvo.feed ?? PADRAO.feed,
      visibilidade: salvo.visibilidade === "todos" ? "todos" : "seguidores",
    };
  } catch {
    return PADRAO;
  }
}

/**
 * O "postar também no Goating" das folhas de compartilhar: o que está marcado (lembrado pra
 * próxima vez) e o publicar, chamado junto com o compartilhar da arte.
 */
export function useTambemNoGoating(publicacao: PublicacaoNova | undefined) {
  const [escolha, setEscolha] = useState<EscolhaNoGoating>(ler);
  const publicar = usePublicar();

  function mudar(e: EscolhaNoGoating) {
    setEscolha(e);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(e));
    } catch {
      // sem armazenamento: vale só nesta vez
    }
  }

  const formatos: FormatoDePublicacao[] = [
    ...(escolha.story ? (["story"] as const) : []),
    ...(escolha.feed ? (["post"] as const) : []),
  ];
  const marcou = !!publicacao && formatos.length > 0;

  /** Posta o que está marcado. Devolve se deu certo (erro já vira aviso na tela). */
  async function publicarMarcados() {
    if (!publicacao || formatos.length === 0) return true;
    try {
      for (const formato of formatos) {
        await publicar.mutateAsync({ formato, visibilidade: escolha.visibilidade, publicacao });
      }
      toast.success(
        formatos.length === 2
          ? tr("Postado nos stories e na Galera!")
          : formatos[0] === "story"
            ? tr("Story no ar por 24h!")
            : tr("Postado na Galera!"),
      );
      return true;
    } catch (e) {
      toast.error(
        tr((e as { message?: string } | null)?.message ?? "Não deu pra postar no Goating agora."),
      );
      return false;
    }
  }

  return { escolha, mudar, marcou, publicarMarcados, publicando: publicar.isPending };
}
