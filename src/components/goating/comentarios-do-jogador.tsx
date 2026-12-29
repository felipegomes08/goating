import { useState, type ReactNode } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Flag, Loader2, MessageSquareText, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { localeAtual } from "@/lib/formato";
import { tr } from "@/lib/idioma";

type Comentario = {
  id: string;
  comentario: string;
  /** só o mês: o banco arredonda, pra data não entregar quem escreveu */
  criado_em: string;
  meu: boolean;
  denunciei: boolean;
  oculto: boolean;
  /** quantos existem ao todo (vem repetido em cada linha) */
  total: number;
};

/** Quantos aparecem direto na seção; o resto abre na lista completa. */
const NA_PREVIA = 3;
/** Quantos a lista completa carrega por vez. */
const POR_PAGINA = 20;

type ErroDoBanco = { message: string } | null;

/** As mensagens das funções do banco já vêm em português e explicam o motivo. */
const mensagem = (erro: { message: string }, reserva: string) =>
  /[áéíóúãõç]/i.test(erro.message) ? tr(erro.message) : reserva;

/**
 * Lista de comentários anônimos (de um jogador ou de uma turma): ninguém vê quem escreveu.
 * Quem escreveu reconhece o seu e pode apagar; qualquer outro pode denunciar. Com 3
 * denúncias o comentário some pros outros, e quem escreveu passa a ver o aviso.
 *
 * A seção mostra só os mais relevantes (o banco já manda nessa ordem); o resto abre numa
 * lista que carrega aos poucos, pra perfil com centenas de comentários não virar um rolo.
 */
export function ListaDeComentarios({
  chave,
  carregar,
  tipo,
  apagar,
  titulo,
  subtitulo,
  vazio,
}: {
  /** chave da consulta: quem grava um comentário novo invalida por ela */
  chave: readonly unknown[];
  carregar: (limite: number, pular: number) => Promise<Comentario[]>;
  tipo: "comentario_jogador" | "comentario_turma";
  apagar: (id: string) => PromiseLike<{ error: ErroDoBanco }>;
  titulo: string;
  subtitulo: string;
  /** o que mostrar sem comentário nenhum; sem isso a seção nem aparece */
  vazio?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [denunciando, setDenunciando] = useState<Comentario | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [vendoTodos, setVendoTodos] = useState(false);

  const previa = useQuery({
    queryKey: [...chave, "previa"],
    queryFn: () => carregar(NA_PREVIA, 0),
  });
  const comentarios = previa.data ?? [];
  const total = comentarios[0]?.total ?? 0;

  const todos = useInfiniteQuery({
    queryKey: [...chave, "todos"],
    queryFn: ({ pageParam }) => carregar(POR_PAGINA, pageParam),
    initialPageParam: 0,
    getNextPageParam: (ultima, paginas) => {
      const lidos = paginas.reduce((n, p) => n + p.length, 0);
      return ultima.length === POR_PAGINA && lidos < (ultima[0]?.total ?? 0) ? lidos : undefined;
    },
    enabled: vendoTodos,
  });
  const listaToda = todos.data?.pages.flat() ?? [];

  async function apagarMeu(c: Comentario) {
    setOcupado(true);
    const { error } = await apagar(c.id);
    setOcupado(false);
    if (error) {
      toast.error(mensagem(error, tr("Não deu pra apagar o comentário.")));
      return;
    }
    toast.success(tr("Comentário apagado."));
    await queryClient.invalidateQueries({ queryKey: chave });
  }

  async function denunciar() {
    if (!denunciando) return;
    setOcupado(true);
    const { error } = await supabase.rpc("denunciar_comentario", {
      p_tipo: tipo,
      p_alvo_id: denunciando.id,
      ...(motivo.trim() ? { p_motivo: motivo.trim() } : {}),
    });
    setOcupado(false);
    if (error) {
      toast.error(mensagem(error, tr("Não deu pra enviar a denúncia.")));
      return;
    }
    toast.success(tr("Denúncia enviada. Obrigado por avisar."));
    setDenunciando(null);
    setMotivo("");
    await queryClient.invalidateQueries({ queryKey: chave });
  }

  if (previa.isLoading) return null;
  if (comentarios.length === 0 && !vazio) return null;

  const item = (c: Comentario) => (
    <ItemDeComentario
      key={c.id}
      c={c}
      ocupado={ocupado}
      onApagar={() => void apagarMeu(c)}
      onDenunciar={() => setDenunciando(c)}
    />
  );

  return (
    <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <MessageSquareText className="size-4 text-primary" />
        {titulo}
        {total > 0 && <span className="font-semibold text-muted-foreground">· {total}</span>}
      </h2>
      <p className="mt-0.5 text-xs text-muted-foreground">{subtitulo}</p>

      {comentarios.length === 0 ? (
        <div className="mt-3 text-sm text-muted-foreground">{vazio}</div>
      ) : (
        <ul className="mt-2 divide-y divide-border">{comentarios.map(item)}</ul>
      )}

      {total > comentarios.length && (
        <button
          type="button"
          onClick={() => setVendoTodos(true)}
          className="mt-1 flex w-full items-center justify-center gap-1 rounded-xl bg-secondary/60 py-2.5 text-sm font-bold text-primary active:scale-[0.98]"
        >
          {tr("Ver todos os {{total}} comentários", { total })}
          <ChevronRight className="size-4" />
        </button>
      )}

      {vendoTodos && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVendoTodos(false);
          }}
        >
          <div
            role="dialog"
            aria-label={titulo}
            className="flex max-h-[85dvh] w-full max-w-[480px] flex-col rounded-t-3xl bg-card pb-[max(var(--sa-bottom),1rem)]"
          >
            <div className="flex items-center gap-2 border-b border-border px-4 py-3">
              <h2 className="min-w-0 flex-1 truncate text-base font-extrabold text-foreground">
                {titulo} · {total}
              </h2>
              <button
                type="button"
                aria-label={tr("Fechar")}
                onClick={() => setVendoTodos(false)}
                className="flex size-9 items-center justify-center rounded-full bg-secondary text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="overflow-y-auto overscroll-contain px-4">
              {todos.isLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <ul className="divide-y divide-border">{listaToda.map(item)}</ul>
              )}
              {todos.hasNextPage && (
                <Button
                  variant="outline"
                  className="my-3 w-full"
                  disabled={todos.isFetchingNextPage}
                  onClick={() => void todos.fetchNextPage()}
                >
                  {todos.isFetchingNextPage && <Loader2 className="mr-2 size-4 animate-spin" />}
                  {tr("Carregar mais")}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {denunciando && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55"
          onClick={(e) => {
            if (e.target === e.currentTarget && !ocupado) setDenunciando(null);
          }}
        >
          <div
            role="dialog"
            aria-label={tr("Denunciar comentário")}
            className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
          >
            <h2 className="text-lg font-extrabold text-foreground">{tr("Denunciar comentário")}</h2>
            <p className="rounded-xl bg-secondary/60 p-3 text-sm text-foreground">
              “{denunciando.comentario}”
            </p>
            <p className="text-sm text-muted-foreground">
              {tr(
                "Use pra ofensa, mentira grave ou exposição de alguém. A denúncia é anônima: quem escreveu não fica sabendo que foi você.",
              )}
            </p>
            <Textarea
              value={motivo}
              maxLength={200}
              rows={2}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder={tr("O que tem de errado? (opcional)")}
            />
            <Button
              variant="destructive"
              className="w-full"
              disabled={ocupado}
              onClick={() => void denunciar()}
            >
              {tr("Enviar denúncia")}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              disabled={ocupado}
              onClick={() => setDenunciando(null)}
            >
              {tr("Cancelar")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function ItemDeComentario({
  c,
  ocupado,
  onApagar,
  onDenunciar,
}: {
  c: Comentario;
  ocupado: boolean;
  onApagar: () => void;
  onDenunciar: () => void;
}) {
  return (
    <li className="py-3">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
          {c.meu && <span className="font-bold text-foreground">{tr("Você escreveu ·")} </span>}
          {new Date(c.criado_em).toLocaleDateString(localeAtual(), {
            month: "short",
            year: "numeric",
            // o mês vem fechado em UTC; no fuso do Brasil cairia no mês anterior
            timeZone: "UTC",
          })}
        </p>
        {c.meu ? (
          <button
            type="button"
            aria-label={tr("Apagar meu comentário")}
            disabled={ocupado}
            onClick={onApagar}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
          >
            <Trash2 className="size-4" />
          </button>
        ) : c.denunciei ? (
          <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">
            {tr("Denunciado")}
          </span>
        ) : (
          <button
            type="button"
            aria-label={tr("Denunciar esse comentário")}
            onClick={onDenunciar}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
          >
            <Flag className="size-4" />
          </button>
        )}
      </div>
      <p className="mt-0.5 text-sm break-words whitespace-pre-line text-foreground">
        {c.comentario}
      </p>
      {c.oculto && (
        <p className="mt-1 text-[11px] font-medium text-destructive">
          {tr("Escondido dos outros por denúncias. Só você está vendo.")}
        </p>
      )}
    </li>
  );
}

/** O que escreveram sobre um jogador nas avaliações pós-pelada, sem dizer quem escreveu. */
export function ComentariosDoJogador({ userId, proprio }: { userId: string; proprio: boolean }) {
  return (
    <ListaDeComentarios
      chave={["comentarios", userId]}
      tipo="comentario_jogador"
      titulo={proprio ? tr("O que falam de você") : tr("O que falam desse jogador")}
      subtitulo={tr("Comentários anônimos de quem jogou junto, deixados na avaliação pós-pelada.")}
      carregar={async (limite, pular) => {
        const { data, error } = await supabase.rpc("comentarios_do_jogador", {
          p_user_id: userId,
          p_limite: limite,
          p_pular: pular,
        });
        if (error) throw error;
        return data;
      }}
      apagar={(id) => supabase.rpc("apagar_meu_comentario", { p_evaluation_id: id })}
    />
  );
}
