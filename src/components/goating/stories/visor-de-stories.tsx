import type { GrupoDeDestaques } from "@/hooks/use-destaques";
import {
  categoriaDeDestaque,
  gerarCapaDosDestaques,
  gerarDestaque,
} from "@/lib/placar/cartao-destaque";
import { VisorDeArtes, type TelaDoVisor } from "@/components/goating/stories/visor-de-artes";
import { PublicarNoGoating } from "@/components/goating/feed/publicar-no-goating";
import { tr } from "@/lib/idioma";

/**
 * As artes de um grupo de destaques da turma (capa + uma por categoria) no visor dos stories.
 * Na arte de um destaque que é meu, dá pra postar no feed do Goating.
 */
export function VisorDeStories({
  grupo,
  turma,
  userId,
  onFechar,
  onViuTudo,
}: {
  grupo: GrupoDeDestaques;
  turma: string;
  userId: string | null;
  onFechar: () => void;
  /** chegou na última arte: o grupo conta como visto */
  onViuTudo: () => void;
}) {
  const base = { tipo: grupo.tipo, titulo: grupo.titulo, turma };
  const telas: TelaDoVisor[] = [
    {
      nome: tr("Destaques"),
      arquivo: "goating-destaques.png",
      gerar: () =>
        gerarCapaDosDestaques({
          ...base,
          linhas: grupo.itens.map((i) => ({
            categoria: i.categoria,
            nomes: i.vencedores.map((v) => v.nome),
            detalhe: i.detalhe,
          })),
        }),
    },
    ...grupo.itens.map((item) => ({
      nome: tr(categoriaDeDestaque(item.categoria).nome),
      arquivo: `goating-${item.categoria}.png`,
      gerar: () =>
        gerarDestaque({
          ...base,
          categoria: item.categoria,
          vencedores: item.vencedores.map((v) => ({ nome: v.nome, fotoUrl: v.fotoUrl })),
          detalhe: item.detalhe,
        }),
    })),
  ];

  return (
    <VisorDeArtes
      chave={grupo.grupo}
      titulo={turma}
      telas={telas}
      onFechar={onFechar}
      onViuTudo={onViuTudo}
      rodape={(i) => {
        // a tela 0 é a capa; as outras são as categorias, na mesma ordem
        const item = i > 0 ? grupo.itens[i - 1] : undefined;
        const meu = item?.vencedores.find((v) => v.userId && v.userId === userId);
        if (!item || !meu?.destaqueId) return null;
        return (
          <PublicarNoGoating
            escuro
            publicacao={{
              tipo: "destaque",
              ref: meu.destaqueId,
              dados: {
                ...base,
                categoria: item.categoria,
                detalhe: item.detalhe,
                vencedores: item.vencedores.map((v) => ({ nome: v.nome, userId: v.userId })),
              },
            }}
          />
        );
      }}
    />
  );
}
