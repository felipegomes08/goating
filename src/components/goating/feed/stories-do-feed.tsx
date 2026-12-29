import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAvatarUrl } from "@/hooks/use-avatar";
import {
  marcarStoryVisto,
  useApagarPublicacao,
  useStoriesDoFeed,
  type StoriesDeAlguem,
} from "@/hooks/use-publicacoes";
import {
  NOME_DO_TIPO,
  REACOES,
  gerarArteDaPublicacao,
  haQuanto,
  nomeDoArquivo,
} from "@/lib/feed/publicacao";
import { VisorDeArtes } from "@/components/goating/stories/visor-de-artes";
import { Avatar } from "@/components/goating/feed/cartao-publicacao";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

/** Meus stories que eu mesmo já abri (só neste aparelho): o anel do "Seu story" fica cinza. */
const CHAVE_MEUS_VISTOS = "goating-meus-stories-vistos";
function lerMeusVistos(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_MEUS_VISTOS) ?? "[]") as string[];
  } catch {
    return [];
  }
}

const ANEL_NOVO =
  "bg-[conic-gradient(from_200deg,var(--color-mint),#2bb673,var(--color-tier-ouro),var(--color-mint))]";

/** Como postar um story: ele nasce do que o app gera (cartinha, resumo, MVP, destaque). */
function FolhaComoPostar({ onFechar }: { onFechar: () => void }) {
  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={tr("Postar um story")}
        className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <h2 className="text-lg font-extrabold text-foreground">{tr("Postar um story")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("Abra o que quer mostrar e toque em")}{" "}
          <span className="font-bold">{tr("Postar no Goating")}</span>
          {tr(". O story fica 24h pra quem te segue.")}
        </p>
        <div className="space-y-2">
          <Button asChild variant="outline" className="w-full justify-start">
            <Link to="/perfil" onClick={onFechar}>
              {tr("🃏 Minha cartinha (Perfil → Compartilhar)")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full justify-start">
            <Link to="/" search={{ aba: "finalizadas" }} onClick={onFechar}>
              {tr("⚽ Resumo ou MVP de uma pelada que joguei")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full justify-start">
            <Link to="/turmas" onClick={onFechar}>
              {tr("🏆 Destaque do mês da minha turma")}
            </Link>
          </Button>
        </div>
        <Button variant="ghost" className="w-full" onClick={onFechar}>
          {tr("Fechar")}
        </Button>
      </div>
    </div>,
    document.body,
  );
}

/** Os stories de uma pessoa no visor: marca cada um como visto; nos meus, quem viu e apagar. */
function VisorDeAlguem({
  grupo,
  userId,
  onFechar,
}: {
  grupo: StoriesDeAlguem;
  userId: string | null;
  onFechar: () => void;
}) {
  const meu = grupo.autorId === userId;
  const apagar = useApagarPublicacao();
  const [reagidos, setReagidos] = useState<Record<string, string>>({});
  const fotoDe = (id: string | null) => (id ? grupo.fotos[id] : null) ?? null;

  return (
    <VisorDeArtes
      chave={grupo.stories.map((s) => s.id).join(",")}
      titulo={meu ? tr("Seu story") : grupo.autorNome}
      telas={grupo.stories.map((s) => ({
        nome: `${tr(NOME_DO_TIPO[s.conteudo.tipo])} · ${haQuanto(s.criadoEm)}`,
        arquivo: nomeDoArquivo(s.conteudo),
        gerar: () => gerarArteDaPublicacao(s.conteudo, s.autorId, fotoDe),
      }))}
      onFechar={onFechar}
      onTela={(i) => {
        const s = grupo.stories[i];
        if (s && !meu && !s.visto) void marcarStoryVisto(s.id);
      }}
      rodape={(i) => {
        const s = grupo.stories[i];
        if (!s) return null;
        if (meu) {
          return (
            <div className="flex items-center justify-between gap-2 text-white">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <Eye className="size-4" /> {tr("Visto por {{vistos}}", { vistos: s.vistos ?? 0 })}
              </span>
              <button
                type="button"
                disabled={apagar.isPending}
                onClick={() => {
                  if (!window.confirm(tr("Apagar esse story?"))) return;
                  apagar.mutate(s.id, {
                    onSuccess: () => {
                      toast.success(tr("Story apagado."));
                      onFechar();
                    },
                    onError: () => toast.error(tr("Não deu pra apagar agora.")),
                  });
                }}
                className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-2 text-sm font-bold"
              >
                <Trash2 className="size-4" /> {tr("Apagar")}
              </button>
            </div>
          );
        }
        return (
          <div className="flex justify-center gap-3">
            {REACOES.map((r) => (
              <button
                key={r.tipo}
                type="button"
                aria-label={tr(r.nome)}
                onClick={() => {
                  setReagidos((v) => ({ ...v, [s.id]: r.tipo }));
                  void supabase
                    .rpc("reagir", { p_publicacao: s.id, p_tipo: r.tipo })
                    .then(({ error }) => {
                      if (error) toast.error(tr("Não deu pra reagir agora."));
                    });
                }}
                className={cn(
                  "flex size-12 items-center justify-center rounded-full bg-white/10 text-2xl active:scale-90",
                  reagidos[s.id] === r.tipo && "bg-white/35 ring-2 ring-white",
                )}
              >
                {r.emoji}
              </button>
            ))}
          </div>
        );
      }}
    />
  );
}

/**
 * Bolinhas dos stories no topo do feed, como no Instagram: primeiro o meu (com o "+"), depois
 * quem eu sigo com story nas últimas 24h. Anel colorido = tem coisa nova; cinza = já vi.
 */
export function StoriesDoFeed({
  userId,
  nome,
  fotoCaminho,
  compacto = false,
}: {
  userId: string | null;
  nome: string;
  fotoCaminho: string | null | undefined;
  /** página rolada: bolinhas menores e sem nomes, pra o cabeçalho fixo ocupar pouco */
  compacto?: boolean;
}) {
  const queryClient = useQueryClient();
  const stories = useStoriesDoFeed(userId);
  const minhaFoto = useAvatarUrl(fotoCaminho);
  const [aberto, setAberto] = useState<string | null>(null);
  const [comoPostar, setComoPostar] = useState(false);
  const [meusVistos, setMeusVistos] = useState<string[]>(lerMeusVistos);

  const grupos = stories.data ?? [];
  const meu = grupos.find((g) => g.autorId === userId);
  const outros = grupos.filter((g) => g.autorId !== userId);
  const grupoAberto = grupos.find((g) => g.autorId === aberto);

  // como no Instagram: depois de ver os próprios stories o anel fica cinza (o story continua lá)
  const viMeusTodos = !!meu && meu.stories.every((s) => meusVistos.includes(s.id));

  function fechar() {
    if (meu && aberto === meu.autorId) {
      const ids = meu.stories.map((s) => s.id);
      setMeusVistos(ids);
      try {
        localStorage.setItem(CHAVE_MEUS_VISTOS, JSON.stringify(ids));
      } catch {
        // sem armazenamento: só não lembra
      }
    }
    setAberto(null);
    void queryClient.invalidateQueries({ queryKey: ["stories-feed"] });
  }

  const bolinha = (visto: boolean, conteudo: ReactNode) => (
    <span
      className={cn(
        "block rounded-full transition-all duration-200",
        compacto ? "p-[2px]" : "p-[3px]",
        visto ? "bg-white/25" : ANEL_NOVO,
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center overflow-hidden rounded-full border-primary bg-primary transition-all duration-200",
          compacto ? "size-10 border-2" : "size-[60px] border-[3px]",
        )}
      >
        {conteudo}
      </span>
    </span>
  );

  return (
    <>
      <section
        aria-label={tr("Stories")}
        data-tour="stories"
        className={cn(
          "-mx-4 flex items-start overflow-x-auto px-4 transition-all duration-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          compacto ? "gap-2 pt-1.5 pb-1.5" : "gap-3 pt-2.5 pb-2",
        )}
      >
        {/* o meu: tocar vê os meus stories (ou ensina a postar); o "+" ensina a postar */}
        <div
          className={cn(
            "relative flex shrink-0 flex-col items-center gap-0.5 transition-all duration-200",
            compacto ? "w-11" : "w-[68px]",
          )}
        >
          <button
            type="button"
            onClick={() => (meu ? setAberto(meu.autorId) : setComoPostar(true))}
            className="block active:scale-95"
          >
            {bolinha(
              !meu || viMeusTodos,
              <Avatar
                foto={minhaFoto}
                nome={nome}
                className={cn("size-full", compacto ? "text-xs" : "text-lg")}
              />,
            )}
          </button>
          <button
            type="button"
            aria-label={tr("Postar um story")}
            onClick={() => setComoPostar(true)}
            className={cn(
              "absolute flex items-center justify-center rounded-full border-2 border-primary bg-mint text-mint-foreground transition-all duration-200",
              compacto ? "top-[26px] -right-0.5 size-[18px]" : "top-[46px] right-1 size-6",
            )}
          >
            <Plus className={compacto ? "size-2.5" : "size-3.5"} strokeWidth={3} />
          </button>
          {!compacto && (
            <span className="w-full truncate text-center text-[11px] font-semibold text-primary-foreground/85">
              {tr("Seu story")}
            </span>
          )}
        </div>

        {outros.map((g) => (
          <button
            key={g.autorId}
            type="button"
            onClick={() => setAberto(g.autorId)}
            aria-label={
              compacto ? tr("Story de {{autorNome}}", { autorNome: g.autorNome }) : undefined
            }
            className={cn(
              "flex shrink-0 flex-col items-center gap-0.5 transition-all duration-200 active:scale-95",
              compacto ? "w-11" : "w-[68px]",
            )}
          >
            {bolinha(
              g.visto,
              <Avatar
                foto={g.fotos[g.autorId]}
                nome={g.autorNome}
                className={cn("size-full", compacto ? "text-xs" : "text-lg")}
              />,
            )}
            {!compacto && (
              <span
                className={cn(
                  "w-full truncate text-center text-[11px]",
                  g.visto ? "text-primary-foreground/60" : "font-bold text-primary-foreground",
                )}
              >
                {g.autorNome.split(" ")[0]}
              </span>
            )}
          </button>
        ))}

        {!compacto && stories.isSuccess && outros.length === 0 && (
          <p className="max-w-[180px] self-center text-[11px] leading-snug text-primary-foreground/70">
            {tr("Os stories de quem você segue aparecem aqui por 24h.")}
          </p>
        )}
      </section>

      {grupoAberto && <VisorDeAlguem grupo={grupoAberto} userId={userId} onFechar={fechar} />}
      {comoPostar && <FolhaComoPostar onFechar={() => setComoPostar(false)} />}
    </>
  );
}
