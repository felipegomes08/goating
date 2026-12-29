import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Crown, Globe, Image as ImageIcon, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useApagarPublicacao, useReagir, type Publicacao } from "@/hooks/use-publicacoes";
import {
  NOME_DO_TIPO,
  REACOES,
  gerarArteDaPublicacao,
  haQuanto,
  nomeDoArquivo,
  type PublicacaoNova,
} from "@/lib/feed/publicacao";
import { categoriaDeDestaque } from "@/lib/placar/cartao-destaque";
import { VisorDeArtes } from "@/components/goating/stories/visor-de-artes";
import { cn } from "@/lib/utils";
import { umaCasa, juntarNomes } from "@/lib/formato";
import { tr } from "@/lib/idioma";
import { siglaDaPosicao } from "@/lib/atributos";
import { detalheDoDestaque, periodoDoDestaque } from "@/lib/placar/destaque-texto";

const dataCurta = (data: string) => {
  const [a, m, d] = data.split("-");
  return a && m && d ? `${d}/${m}` : data;
};

const virgula = (n: number) => umaCasa(n);

export function Avatar({
  foto,
  nome,
  className,
}: {
  foto: string | null | undefined;
  nome: string;
  className?: string;
}) {
  return foto ? (
    <img src={foto} alt="" className={cn("rounded-full object-cover", className)} />
  ) : (
    <span
      className={cn(
        "flex items-center justify-center rounded-full bg-primary font-extrabold text-primary-foreground",
        className,
      )}
    >
      {nome.charAt(0).toUpperCase()}
    </span>
  );
}

/** Linha "rótulo ... valor" dos números do post. */
function Linha({ rotulo, valor }: { rotulo: ReactNode; valor: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="min-w-0 truncate text-muted-foreground">{rotulo}</span>
      <span className="shrink-0 font-bold text-foreground tabular-nums">{valor}</span>
    </div>
  );
}

/** O miolo do post, em texto e números (a arte só é desenhada se a pessoa pedir). */
function Conteudo({ c, foto }: { c: PublicacaoNova; foto: string | null }) {
  switch (c.tipo) {
    case "resumo_pelada": {
      const d = c.dados;
      return (
        <div className="space-y-3">
          <div>
            <p className="text-xs font-bold text-muted-foreground">
              {d.titulo} · {dataCurta(d.data)}
            </p>
            <p className="text-base leading-snug font-extrabold text-foreground">{d.manchete}</p>
          </div>
          {d.placar ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-muted/60 px-3 py-3">
              <span className="truncate text-right text-sm font-extrabold">{d.placar.timeA}</span>
              <span className="text-2xl font-black tabular-nums">
                {`${d.placar.golsA} × ${d.placar.golsB}`}
              </span>
              <span className="truncate text-sm font-extrabold">{d.placar.timeB}</span>
            </div>
          ) : d.tabela && d.tabela.length > 0 ? (
            <div className="space-y-1 rounded-2xl bg-muted/60 px-3 py-2">
              {d.tabela.slice(0, 3).map((t, i) => (
                <Linha
                  key={t.nome}
                  rotulo={`${i + 1}º ${t.nome}`}
                  valor={tr("{{vitorias}}V {{empates}}E {{derrotas}}D", {
                    vitorias: t.vitorias,
                    empates: t.empates,
                    derrotas: t.derrotas,
                  })}
                />
              ))}
            </div>
          ) : null}
          {d.artilharia.length > 0 && (
            <div className="space-y-1">
              {d.artilharia.slice(0, 3).map((a) => (
                <Linha key={a.nome} rotulo={`⚽ ${a.nome}`} valor={a.gols} />
              ))}
              {d.destaques?.assistencias[0] && (
                <Linha
                  rotulo={`🅰️ ${d.destaques.assistencias[0].nome}`}
                  valor={tr("{{total}} assist.", { total: d.destaques.assistencias[0].total })}
                />
              )}
            </div>
          )}
        </div>
      );
    }
    case "mvp": {
      const d = c.dados;
      return (
        <div className="flex items-center gap-3 rounded-2xl border border-tier-ouro/40 bg-tier-ouro/10 p-3">
          <Avatar foto={foto} nome={d.nome} className="size-16 shrink-0 text-xl" />
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-extrabold tracking-wide text-tier-ouro">
              <Crown className="size-3.5" /> {tr("MVP DA PELADA")}
            </p>
            <p className="truncate text-base font-extrabold text-foreground">{d.pelada}</p>
            <p className="text-xs text-muted-foreground">
              {d.nota !== null
                ? tr("Nota {{nota}} · {{avaliacoes}} avaliações", {
                    nota: virgula(d.nota),
                    avaliacoes: d.avaliacoes,
                  })
                : ""}
              {d.gols ? ` · ${d.gols} ${d.gols === 1 ? tr("gol") : tr("gols")}` : ""}
              {d.assistencias
                ? tr(" · {{assistencias}} assist.", { assistencias: d.assistencias })
                : ""}
            </p>
            <p className="text-xs font-semibold text-foreground">
              {tr("{{mvps}}º MVP da carreira", { mvps: d.mvps })}
            </p>
          </div>
        </div>
      );
    }
    case "cartinha": {
      const d = c.dados;
      return (
        <div className="flex items-center gap-3 rounded-2xl bg-primary p-3 text-primary-foreground">
          <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/10">
            <span className="text-2xl leading-none font-black tabular-nums">
              {Math.round(d.overall)}
            </span>
            <span className="text-[10px] font-extrabold">{siglaDaPosicao(d.posicao)}</span>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold tracking-wide text-mint">
              {d.conquista
                ? tr("SUBIU PRA {{tier}}", { tier: tr(d.tier ?? "").toUpperCase() })
                : tr("MINHA CARTINHA")}
            </p>
            <p className="truncate text-base font-extrabold">{d.nome}</p>
            <p className="text-xs text-primary-foreground/75">
              {tr("{{tier}} · {{peladas}} peladas · {{mvps}} MVPs · {{xp}} XP", {
                tier: tr(d.tier ?? "Sem tier"),
                peladas: d.peladas,
                mvps: d.mvps,
                xp: d.xp,
              })}
            </p>
          </div>
        </div>
      );
    }
    case "destaque": {
      const d = c.dados;
      const cat = categoriaDeDestaque(d.categoria);
      return (
        <div
          className="rounded-2xl p-3"
          style={{ background: `color-mix(in oklch, ${cat.cor} 16%, transparent)` }}
        >
          <p className="text-[11px] font-extrabold tracking-wide" style={{ color: cat.cor }}>
            {cat.emoji} {tr(cat.nome).toUpperCase()} ·{" "}
            {periodoDoDestaque(d.tipo, d.titulo).toUpperCase()}
          </p>
          <p className="truncate text-base font-extrabold text-foreground">
            {juntarNomes(d.vencedores.map((v) => v.nome))}
          </p>
          <p className="text-xs text-muted-foreground">
            {detalheDoDestaque(d.detalhe)} · {d.turma}
          </p>
        </div>
      );
    }
  }
}

function linkDe(p: Publicacao) {
  const c = p.conteudo;
  if (c.tipo === "resumo_pelada")
    return { to: "/pelada/$id/resumo" as const, params: { id: c.ref } };
  if (c.tipo === "mvp") return { to: "/pelada/$id" as const, params: { id: c.ref } };
  return { to: "/jogador/$id" as const, params: { id: p.autorId } };
}

/** Um post da aba Galera: quem postou, os números, ver a arte e as reações. */
export function CartaoPublicacao({ p, userId }: { p: Publicacao; userId: string | null }) {
  const reagir = useReagir(userId);
  const apagar = useApagarPublicacao();
  const [vendoArte, setVendoArte] = useState(false);
  const meu = p.autorId === userId;
  const foto = p.fotos[p.autorId] ?? null;

  return (
    <article className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-sm">
      <header className="flex items-center gap-2.5">
        <Link to="/jogador/$id" params={{ id: p.autorId }} className="shrink-0">
          <Avatar foto={foto} nome={p.autorNome} className="size-10 text-sm" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            to="/jogador/$id"
            params={{ id: p.autorId }}
            className="block truncate text-sm font-extrabold text-foreground"
          >
            {p.autorNome}
          </Link>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            {tr(NOME_DO_TIPO[p.conteudo.tipo])} · {haQuanto(p.criadoEm)} ·{" "}
            {p.visibilidade === "todos" ? (
              <Globe className="size-3" aria-label={tr("Todo mundo")} />
            ) : (
              <Users className="size-3" aria-label={tr("Seguidores")} />
            )}
          </p>
        </div>
        {meu && (
          <button
            type="button"
            aria-label={tr("Apagar publicação")}
            disabled={apagar.isPending}
            onClick={() => {
              if (!window.confirm(tr("Apagar essa publicação?"))) return;
              apagar.mutate(p.id, {
                onSuccess: () => toast.success(tr("Publicação apagada.")),
                onError: () => toast.error(tr("Não deu pra apagar agora.")),
              });
            }}
            className="p-2 text-muted-foreground"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </header>

      <Link {...linkDe(p)} className="block active:opacity-80">
        <Conteudo c={p.conteudo} foto={foto} />
      </Link>

      <footer className="flex items-center gap-1.5">
        {REACOES.map((r) => {
          const n = p.reacoes[r.tipo] ?? 0;
          const minha = p.minhaReacao === r.tipo;
          return (
            <button
              key={r.tipo}
              type="button"
              aria-label={tr(r.nome)}
              aria-pressed={minha}
              onClick={() =>
                reagir.mutate(
                  { id: p.id, tipo: r.tipo },
                  { onError: () => toast.error(tr("Não deu pra reagir agora.")) },
                )
              }
              className={cn(
                "flex h-9 items-center gap-1 rounded-full border px-2.5 text-sm active:scale-95",
                minha ? "border-primary bg-primary/10 font-bold" : "border-border bg-background",
              )}
            >
              <span className="text-base leading-none">{r.emoji}</span>
              {n > 0 && <span className="text-xs tabular-nums">{n}</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setVendoArte(true)}
          className="ml-auto flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold text-primary"
        >
          <ImageIcon className="size-4" /> {tr("Ver arte")}
        </button>
      </footer>

      {vendoArte && (
        <VisorDeArtes
          chave={p.id}
          titulo={p.autorNome}
          telas={[
            {
              nome: tr(NOME_DO_TIPO[p.conteudo.tipo]),
              arquivo: nomeDoArquivo(p.conteudo),
              gerar: () =>
                gerarArteDaPublicacao(
                  p.conteudo,
                  p.autorId,
                  (id) => (id ? p.fotos[id] : null) ?? null,
                ),
            },
          ]}
          onFechar={() => setVendoArte(false)}
        />
      )}
    </article>
  );
}
