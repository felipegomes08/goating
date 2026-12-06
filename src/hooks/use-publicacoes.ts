import { useEffect, useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  semFotos,
  type FormatoDePublicacao,
  type PublicacaoNova,
  type TipoDeReacao,
  type Visibilidade,
} from "@/lib/feed/publicacao";

/** foto assinada de cada usuário (null = sem foto) */
export type Fotos = Record<string, string | null>;

export type Publicacao = {
  id: string;
  autorId: string;
  autorNome: string;
  autorHandle: string | null;
  criadoEm: string;
  visibilidade: Visibilidade;
  conteudo: PublicacaoNova;
  reacoes: Partial<Record<TipoDeReacao, number>>;
  minhaReacao: TipoDeReacao | null;
  fotos: Fotos;
};

export type StoryDoFeed = {
  id: string;
  autorId: string;
  conteudo: PublicacaoNova;
  criadoEm: string;
  visto: boolean;
  /** só nos meus: quantas pessoas já viram */
  vistos: number | null;
};

export type StoriesDeAlguem = {
  autorId: string;
  autorNome: string;
  fotos: Fotos;
  stories: StoryDoFeed[];
  /** todos vistos */
  visto: boolean;
};

const POR_PAGINA = 20;

/** Assina as fotos (bucket avatars) de quem aparece: autores e vencedores dos destaques. */
async function assinarFotos(ids: string[]): Promise<Fotos> {
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) return {};
  const { data: perfis } = await supabase.from("profiles").select("id, foto_url").in("id", unicos);
  const caminhos = (perfis ?? []).flatMap((p) => (p.foto_url ? [p.foto_url] : []));
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("avatars").createSignedUrls(caminhos, 3600)
    : { data: [] as { path: string | null; signedUrl: string }[] };
  const fotos: Fotos = {};
  for (const id of unicos) {
    const caminho = (perfis ?? []).find((p) => p.id === id)?.foto_url;
    fotos[id] = caminho
      ? ((assinadas ?? []).find((a) => a.path === caminho)?.signedUrl ?? null)
      : null;
  }
  return fotos;
}

const conteudoDe = (tipo: string, ref: string, dados: Json) =>
  ({ tipo, ref, dados }) as unknown as PublicacaoNova;

/** quem aparece com foto numa publicação: o autor e, no destaque, quem levou junto */
function idsComFoto(autorId: string, conteudo: PublicacaoNova) {
  return conteudo.tipo === "destaque"
    ? [autorId, ...conteudo.dados.vencedores.flatMap((v) => (v.userId ? [v.userId] : []))]
    : [autorId];
}

/** Aba Galera: posts meus, de quem eu sigo e os abertos da minha cidade, de 20 em 20. */
export function useFeedDaGalera(userId: string | null) {
  return useInfiniteQuery({
    queryKey: ["feed-galera", userId],
    enabled: !!userId,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<Publicacao[]> => {
      const { data, error } = await supabase.rpc("feed_da_galera", {
        p_antes: pageParam,
        p_limite: POR_PAGINA,
      });
      if (error) throw error;
      const linhas = data.map((l) => ({ ...l, conteudo: conteudoDe(l.tipo, l.ref, l.dados) }));
      const fotos = await assinarFotos(linhas.flatMap((l) => idsComFoto(l.autor_id, l.conteudo)));
      return linhas.map((l) => ({
        id: l.id,
        autorId: l.autor_id,
        autorNome: l.autor_nome,
        autorHandle: l.autor_handle,
        criadoEm: l.criado_em,
        visibilidade: l.visibilidade as Visibilidade,
        conteudo: l.conteudo,
        reacoes: (l.reacoes ?? {}) as Publicacao["reacoes"],
        minhaReacao: l.minha_reacao as TipoDeReacao | null,
        fotos,
      }));
    },
    getNextPageParam: (pagina) =>
      pagina.length === POR_PAGINA ? pagina[pagina.length - 1]!.criadoEm : undefined,
  });
}

/** Stories de 24h: os meus primeiro, depois quem eu não vi, depois os vistos. */
export function useStoriesDoFeed(userId: string | null) {
  return useQuery({
    queryKey: ["stories-feed", userId],
    enabled: !!userId,
    queryFn: async (): Promise<StoriesDeAlguem[]> => {
      const { data, error } = await supabase.rpc("stories_do_feed");
      if (error) throw error;
      const grupos = new Map<string, StoriesDeAlguem>();
      const ids: string[] = [];
      for (const l of data) {
        const conteudo = conteudoDe(l.tipo, l.ref, l.dados);
        ids.push(...idsComFoto(l.autor_id, conteudo));
        let g = grupos.get(l.autor_id);
        if (!g) {
          g = { autorId: l.autor_id, autorNome: l.autor_nome, fotos: {}, stories: [], visto: true };
          grupos.set(l.autor_id, g);
        }
        g.stories.push({
          id: l.id,
          autorId: l.autor_id,
          conteudo,
          criadoEm: l.criado_em,
          visto: l.visto,
          vistos: l.vistos,
        });
        if (!l.visto && l.autor_id !== userId) g.visto = false;
      }
      const fotos = await assinarFotos(ids);
      const lista = [...grupos.values()].map((g) => ({ ...g, fotos }));
      const ultimo = (g: StoriesDeAlguem) => g.stories[g.stories.length - 1]!.criadoEm;
      return lista.sort(
        (a, b) =>
          Number(b.autorId === userId) - Number(a.autorId === userId) ||
          Number(a.visto) - Number(b.visto) ||
          ultimo(b).localeCompare(ultimo(a)),
      );
    },
  });
}

export function usePublicar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      formato: FormatoDePublicacao;
      visibilidade: Visibilidade;
      publicacao: PublicacaoNova;
    }) => {
      const p = semFotos(v.publicacao);
      const { error } = await supabase.rpc("publicar", {
        p_formato: v.formato,
        p_tipo: p.tipo,
        p_ref: p.ref,
        p_visibilidade: v.visibilidade,
        p_dados: p.dados as unknown as Json,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["feed-galera"] });
      void queryClient.invalidateQueries({ queryKey: ["stories-feed"] });
    },
  });
}

export function useApagarPublicacao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("apagar_publicacao", { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["feed-galera"] });
      void queryClient.invalidateQueries({ queryKey: ["stories-feed"] });
    },
  });
}

/** Mesma reação de novo tira; outra troca. Muda na tela na hora e acerta com o banco depois. */
export function useReagir(userId: string | null) {
  const queryClient = useQueryClient();
  const chave = ["feed-galera", userId];
  return useMutation({
    mutationFn: async (v: { id: string; tipo: TipoDeReacao }) => {
      const { error } = await supabase.rpc("reagir", { p_publicacao: v.id, p_tipo: v.tipo });
      if (error) throw error;
    },
    onMutate: async (v) => {
      await queryClient.cancelQueries({ queryKey: chave });
      const antes = queryClient.getQueryData<InfiniteData<Publicacao[]>>(chave);
      queryClient.setQueryData<InfiniteData<Publicacao[]>>(chave, (velho) =>
        velho
          ? {
              ...velho,
              pages: velho.pages.map((pagina) =>
                pagina.map((p) => {
                  if (p.id !== v.id) return p;
                  const reacoes = { ...p.reacoes };
                  if (p.minhaReacao) reacoes[p.minhaReacao] = (reacoes[p.minhaReacao] ?? 1) - 1;
                  const nova = p.minhaReacao === v.tipo ? null : v.tipo;
                  if (nova) reacoes[nova] = (reacoes[nova] ?? 0) + 1;
                  return { ...p, reacoes, minhaReacao: nova };
                }),
              ),
            }
          : velho,
      );
      return { antes };
    },
    onError: (_erro, _v, ctx) => {
      if (ctx?.antes) queryClient.setQueryData(chave, ctx.antes);
    },
  });
}

export async function marcarStoryVisto(id: string) {
  await supabase.rpc("marcar_story_visto", { p_id: id });
}

const CHAVE_GALERA_VISTA = "goating-galera-vista-em";
const EVENTO_GALERA_VISTA = "goating-galera-vista";

function lerGaleraVistaEm() {
  try {
    return localStorage.getItem(CHAVE_GALERA_VISTA);
  } catch {
    return null;
  }
}

/** Abriu a Galera: o que já existe deixa de contar como novo. */
export function marcarGaleraVista() {
  try {
    localStorage.setItem(CHAVE_GALERA_VISTA, new Date().toISOString());
  } catch {
    // sem localStorage: a bolinha volta na próxima abertura, sem problema
  }
  window.dispatchEvent(new Event(EVENTO_GALERA_VISTA));
}

/** Tem post de outra pessoa na Galera depois da última vez que eu abri a seção? */
export function useTemPostNovo(userId: string | null) {
  const [vistaEm, setVistaEm] = useState<string | null>(lerGaleraVistaEm);

  useEffect(() => {
    const atualizar = () => setVistaEm(lerGaleraVistaEm());
    window.addEventListener(EVENTO_GALERA_VISTA, atualizar);
    return () => window.removeEventListener(EVENTO_GALERA_VISTA, atualizar);
  }, []);

  const ultimo = useQuery({
    queryKey: ["galera-ultimo", userId],
    enabled: !!userId,
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("feed_da_galera", { p_limite: 5 });
      if (error) throw error;
      // o mais novo de outra pessoa (os meus não contam como novidade)
      return data.find((l) => l.autor_id !== userId)?.criado_em ?? null;
    },
  });

  const maisNovo = ultimo.data;
  if (!maisNovo) return false;
  return !vistaEm || new Date(maisNovo).getTime() > new Date(vistaEm).getTime();
}
