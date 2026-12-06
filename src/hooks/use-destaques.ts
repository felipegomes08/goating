import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  CATEGORIAS_DE_DESTAQUE,
  type CategoriaDeDestaque,
  type TipoDeDestaque,
} from "@/lib/placar/cartao-destaque";

export type Vencedor = {
  nome: string;
  userId: string | null;
  fotoUrl: string | null;
  /** linha em `destaques` (pra postar no feed do Goating) */
  destaqueId: string;
};

/** Uma categoria de um grupo: quem levou (um ou mais, no empate) e o número. */
export type ItemDoDestaque = {
  categoria: CategoriaDeDestaque;
  detalhe: string;
  vencedores: Vencedor[];
};

/** Um story: os destaques de um período (liga, mês ou ano). */
export type GrupoDeDestaques = {
  /** 'mes:2026-10', 'ano:2026', 'liga:<id>' */
  grupo: string;
  tipo: TipoDeDestaque;
  titulo: string;
  criadoEm: string;
  itens: ItemDoDestaque[];
  visto: boolean;
};

/** Até quanto tempo depois de sair um story (de liga ou mês) continua na turma. */
const DIAS_NA_TURMA = 90;

/**
 * Destaques da turma agrupados por período, do mais novo pro mais antigo, com as fotos dos
 * vencedores já assinadas e se eu já vi cada grupo.
 */
export function useDestaquesDaTurma(crewId: string, userId: string | null) {
  return useQuery({
    queryKey: ["destaques", crewId, userId],
    enabled: !!userId,
    queryFn: async (): Promise<GrupoDeDestaques[]> => {
      const desde = new Date(Date.now() - DIAS_NA_TURMA * 86_400_000).toISOString();
      const [destaquesRes, vistosRes] = await Promise.all([
        supabase
          .from("destaques")
          .select("id, tipo, referencia, titulo, categoria, user_id, nome, detalhe, criado_em")
          .eq("crew_id", crewId)
          .order("criado_em", { ascending: false })
          .limit(500),
        supabase.from("destaques_vistos").select("grupo").eq("crew_id", crewId),
      ]);
      if (destaquesRes.error) throw destaquesRes.error;
      // o do ano fica o ano inteiro; liga e mês, só os recentes
      const linhas = destaquesRes.data.filter((l) => l.tipo === "ano" || l.criado_em >= desde);
      const vistos = new Set((vistosRes.data ?? []).map((v) => v.grupo));

      // fotos de quem tem conta
      const ids = [...new Set(linhas.flatMap((l) => (l.user_id ? [l.user_id] : [])))];
      const { data: perfis } = ids.length
        ? await supabase.from("profiles").select("id, foto_url").in("id", ids)
        : { data: [] as { id: string; foto_url: string | null }[] };
      const caminhos = (perfis ?? []).flatMap((p) => (p.foto_url ? [p.foto_url] : []));
      const { data: assinadas } = caminhos.length
        ? await supabase.storage.from("avatars").createSignedUrls(caminhos, 3600)
        : { data: [] as { path: string | null; signedUrl: string }[] };
      const fotoDe = (userId: string | null) => {
        const caminho = (perfis ?? []).find((p) => p.id === userId)?.foto_url;
        return caminho
          ? ((assinadas ?? []).find((a) => a.path === caminho)?.signedUrl ?? null)
          : null;
      };

      const grupos = new Map<string, GrupoDeDestaques>();
      for (const l of linhas) {
        const chave = `${l.tipo}:${l.referencia}`;
        let g = grupos.get(chave);
        if (!g) {
          g = {
            grupo: chave,
            tipo: l.tipo as TipoDeDestaque,
            titulo: l.titulo,
            criadoEm: l.criado_em,
            itens: [],
            visto: vistos.has(chave),
          };
          grupos.set(chave, g);
        }
        let item = g.itens.find((i) => i.categoria === l.categoria);
        if (!item) {
          item = {
            categoria: l.categoria as CategoriaDeDestaque,
            detalhe: l.detalhe,
            vencedores: [],
          };
          g.itens.push(item);
        }
        item.vencedores.push({
          nome: l.nome,
          userId: l.user_id,
          fotoUrl: fotoDe(l.user_id),
          destaqueId: l.id,
        });
      }
      const ordem = CATEGORIAS_DE_DESTAQUE.map((c) => c.id);
      for (const g of grupos.values()) {
        g.itens.sort((a, b) => ordem.indexOf(a.categoria) - ordem.indexOf(b.categoria));
      }
      return [...grupos.values()];
    },
  });
}
