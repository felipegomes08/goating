import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { House, Image as ImageIcon, Pencil, Share2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { TabelaTimes } from "@/components/goating/tabela-times";
import { TabelaEstatisticasDoDia } from "@/components/goating/tabela-estatisticas-do-dia";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { carregarElenco, compartilhar, podeGerirPelada } from "@/lib/placar/dados";
import { FolhaPoster } from "@/components/goating/folha-poster";
import { SeloPremium } from "@/components/goating/selo-premium";
import { usePremiums } from "@/hooks/use-premiums";
import {
  campeoesDoDia,
  corDoTime,
  nomeDoTime,
  tabelaDosTimes,
  textoDoPlacar,
  type JogoFinal,
} from "@/lib/placar/estado";
import { localeAtual } from "@/lib/formato";
import { tr } from "@/lib/idioma";

export const Route = createFileRoute("/pelada/$id_/resumo")({
  ssr: false,
  head: () => ({ meta: [{ title: tr("Resumo da pelada · Goating") }] }),
  component: ResumoDaPelada,
});

function ResumoDaPelada() {
  const { id } = useParams({ from: "/pelada/$id_/resumo" });
  const { userId, carregando } = useSession();
  const [folhaPoster, setFolhaPoster] = useState(false);

  const consulta = useQuery({
    queryKey: ["pelada-resumo", id],
    enabled: !!userId,
    queryFn: async () => {
      const [peladaRes, jogosRes, elenco] = await Promise.all([
        supabase
          .from("matches")
          .select(
            "id, titulo, data, crew_id, nomes_times, cores_times, contagem_vitoria, placar_finalizado_em, organizador_id",
          )
          .eq("id", id)
          .maybeSingle(),
        supabase.from("games").select("*").eq("match_id", id).order("ordem"),
        carregarElenco(id),
      ]);
      if (peladaRes.error) throw peladaRes.error;
      if (jogosRes.error) throw jogosRes.error;
      if (!peladaRes.data) return null;
      // organizador e admins da turma corrigem gols e assistências daqui também
      const podeGerir = await podeGerirPelada(peladaRes.data, userId!);
      return { pelada: peladaRes.data, jogos: jogosRes.data, elenco, podeGerir };
    },
  });
  // quem é Premium sai com a coroa no resumo e com o nome dourado no pôster
  const premiums = usePremiums(consulta.data?.elenco.map((j) => j.userId) ?? []);

  if (carregando || consulta.isLoading) {
    return (
      <div className="app-shell space-y-3 p-4">
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const dados = consulta.data;
  if (!dados || !dados.pelada.placar_finalizado_em || dados.jogos.length === 0) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {userId
            ? tr("Essa pelada ainda não tem placar finalizado.")
            : tr("Entre na sua conta para ver o resumo.")}
        </p>
        <Button asChild>
          {userId ? (
            <Link to="/pelada/$id" params={{ id }}>
              {tr("Voltar pra pelada")}
            </Link>
          ) : (
            <Link to="/auth">{tr("Entrar no Goating")}</Link>
          )}
        </Button>
      </div>
    );
  }

  const { pelada, jogos, elenco } = dados;
  const nomeTime = (time: number) => nomeDoTime(pelada.nomes_times, time);
  const corTime = (time: number) => corDoTime(time, pelada.cores_times);
  const finais: JogoFinal[] = jogos.map((j) => ({
    times: [j.time_a, j.time_b],
    placar: [j.gols_a, j.gols_b],
    vencedor: j.vencedor,
  }));
  const penaltisDe = (j: (typeof jogos)[number]): [number, number] | null =>
    j.penaltis_a !== null && j.penaltis_b !== null ? [j.penaltis_a, j.penaltis_b] : null;
  const nosPenaltis = jogos.flatMap((j) => {
    const penaltis = penaltisDe(j);
    return penaltis ? [{ jogo: j, penaltis }] : [];
  });
  const tabela = tabelaDosTimes(finais);
  const campeoes = campeoesDoDia(tabela);
  const jogoUnico = jogos.length === 1 ? jogos[0] : undefined;
  const artilharia = elenco
    .filter((j) => j.gols > 0)
    .sort((a, b) => b.gols - a.gols || a.nome.localeCompare(b.nome));
  const maisGols = artilharia[0]?.gols ?? 0;
  const ranking = (campo: "assistencias" | "defesas") =>
    elenco
      .filter((j) => j[campo] > 0)
      .sort((a, b) => b[campo] - a[campo] || a.nome.localeCompare(b.nome))
      .map((j) => ({ memberId: j.memberId, nome: j.nome, time: j.time, total: j[campo] }));
  const assistencias = ranking("assistencias");
  const defesas = ranking("defesas");
  const comCartao = elenco.filter((j) => j.amarelos + j.azuis + j.vermelhos > 0);
  const cartoes = {
    amarelos: elenco.reduce((soma, j) => soma + j.amarelos, 0),
    azuis: elenco.reduce((soma, j) => soma + j.azuis, 0),
    vermelhos: elenco.reduce((soma, j) => soma + j.vermelhos, 0),
  };
  const penaltisDoUnico = jogoUnico ? penaltisDe(jogoUnico) : null;
  const dataTexto = new Date(`${pelada.data}T12:00:00`).toLocaleDateString(localeAtual(), {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
  const manchete =
    campeoes.length === 1 && campeoes[0] !== undefined
      ? `${nomeTime(campeoes[0])} ${jogoUnico ? (penaltisDoUnico ? tr("venceu nos pênaltis") : tr("venceu")) : tr("foi o campeão do dia")}`
      : tr("Terminou tudo igual");

  const dadosDoPoster = {
    titulo: pelada.titulo,
    data: dataTexto,
    manchete,
    placar: jogoUnico
      ? {
          timeA: nomeTime(jogoUnico.time_a),
          golsA: jogoUnico.gols_a,
          timeB: nomeTime(jogoUnico.time_b),
          golsB: jogoUnico.gols_b,
          penaltis: penaltisDoUnico,
        }
      : undefined,
    notas: jogoUnico
      ? undefined
      : nosPenaltis.map(({ jogo, penaltis }) =>
          tr("Jogo {{ordem}} nos pênaltis: {{time_a}} {{penaltis}} × {{penaltis2}} {{time_b}}", {
            ordem: jogo.ordem,
            time_a: nomeTime(jogo.time_a),
            penaltis: penaltis[0],
            penaltis2: penaltis[1],
            time_b: nomeTime(jogo.time_b),
          }),
        ),
    destaques: { assistencias, defesas, cartoes },
    tabela: jogoUnico
      ? undefined
      : tabela.map((l) => ({
          nome: nomeTime(l.time),
          vitorias: l.vitorias,
          empates: l.empates,
          derrotas: l.derrotas,
        })),
    artilharia: artilharia.map((j) => ({
      nome: j.nome,
      gols: j.gols,
      premium: !!j.userId && premiums.has(j.userId),
    })),
  };

  async function compartilharResumo() {
    const linhas = [`⚽ ${pelada.titulo} · ${dataTexto}`, ""];
    if (jogoUnico) {
      linhas.push(
        `${nomeTime(jogoUnico.time_a)} ${textoDoPlacar([jogoUnico.gols_a, jogoUnico.gols_b], penaltisDoUnico)} ${nomeTime(jogoUnico.time_b)}`,
      );
    } else {
      linhas.push(`🏆 ${manchete}`, "");
      for (const l of tabela)
        linhas.push(
          tr("{{time}}: {{vitorias}}V {{empates}}E {{derrotas}}D", {
            time: nomeTime(l.time),
            vitorias: l.vitorias,
            empates: l.empates,
            derrotas: l.derrotas,
          }),
        );
      for (const { jogo, penaltis } of nosPenaltis)
        linhas.push(
          tr("Jogo {{ordem}} nos pênaltis: {{time_a}} {{penaltis}} × {{penaltis2}} {{time_b}}", {
            ordem: jogo.ordem,
            time_a: nomeTime(jogo.time_a),
            penaltis: penaltis[0],
            penaltis2: penaltis[1],
            time_b: nomeTime(jogo.time_b),
          }),
        );
    }
    if (artilharia.length > 0) {
      linhas.push("", "*Artilharia*");
      for (const j of artilharia)
        linhas.push(`${j.gols === maisGols ? "👑" : "•"} ${j.nome}: ${j.gols}`);
    }
    if (assistencias.length > 0) {
      linhas.push("", tr("*Assistências*"));
      for (const j of assistencias) linhas.push(`• ${j.nome}: ${j.total}`);
    }
    if (defesas.length > 0) {
      linhas.push("", tr("*Defesas épicas*"));
      for (const j of defesas) linhas.push(`🧤 ${j.nome}: ${j.total}`);
    }
    if (comCartao.length > 0) {
      linhas.push("", tr("*Cartões*"));
      for (const j of comCartao)
        linhas.push(
          `• ${j.nome}: ${"🟨".repeat(j.amarelos)}${"🟦".repeat(j.azuis)}${"🟥".repeat(j.vermelhos)}`,
        );
    }
    const resultado = await compartilhar(linhas.join("\n"));
    if (resultado === "copiado") toast.success(tr("Resumo copiado. Cola no grupo!"));
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="bg-primary px-4 pt-4 pb-6">
        {/* sem setinha de voltar: a pelada acabou, e voltar cairia no placar ou no sorteio */}
        <span className="text-xs font-semibold tracking-wide text-mint uppercase">
          {tr("Resumo da pelada")}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold text-primary-foreground">{pelada.titulo}</h1>
        <p className="mt-1 text-sm text-mint first-letter:uppercase">{dataTexto}</p>

        {jogoUnico ? (
          <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-primary-foreground">
            <div>
              <p className="truncate text-sm font-bold uppercase">{nomeTime(jogoUnico.time_a)}</p>
              <p className="text-6xl leading-none font-black tabular-nums">{jogoUnico.gols_a}</p>
            </div>
            <span className="text-2xl font-bold text-mint">×</span>
            <div>
              <p className="truncate text-sm font-bold uppercase">{nomeTime(jogoUnico.time_b)}</p>
              <p className="text-6xl leading-none font-black tabular-nums">{jogoUnico.gols_b}</p>
            </div>
          </div>
        ) : null}
        {penaltisDoUnico && (
          <p className="mt-2 text-center text-sm font-bold text-tier-ouro">
            {tr("Pênaltis: {{penaltisDoUnico}} × {{penaltisDoUnico2}}", {
              penaltisDoUnico: penaltisDoUnico[0],
              penaltisDoUnico2: penaltisDoUnico[1],
            })}
          </p>
        )}
        <p className="mt-4 flex items-center justify-center gap-2 text-center text-base font-extrabold text-primary-foreground">
          <Trophy className="size-5 text-tier-ouro" /> {manchete}
        </p>
      </header>

      <div className="space-y-4 p-4">
        {/* gols, assistências, defesas e cartões de cada um, ordenável tocando no cabeçalho */}
        <TabelaEstatisticasDoDia
          elenco={elenco}
          nomeTime={nomeTime}
          corTexto={(time) => corTime(time).texto}
          ehPremium={(uid) => !!uid && premiums.has(uid)}
        />

        {!jogoUnico && (
          <TabelaTimes tabela={tabela} nomeTime={nomeTime} cores={pelada.cores_times} />
        )}

        {!jogoUnico && (
          <section className="rounded-2xl bg-card p-4 shadow-[var(--shadow-card)]">
            <h2 className="mb-1 text-sm font-bold text-foreground">
              {tr("Jogos ({{jogos}})", { jogos: jogos.length })}
            </h2>
            <ul className="divide-y divide-border">
              {jogos.map((j) => (
                <li key={j.id} className="flex items-center gap-2 py-2 text-sm">
                  <span className="w-5 text-xs font-bold text-muted-foreground">{j.ordem}</span>
                  <span
                    className={cn(
                      "flex-1 truncate text-right font-semibold",
                      corTime(j.time_a).texto,
                    )}
                  >
                    {nomeTime(j.time_a)}
                  </span>
                  <span className="font-extrabold tabular-nums">
                    {textoDoPlacar([j.gols_a, j.gols_b], penaltisDe(j), true)}
                  </span>
                  <span className={cn("flex-1 truncate font-semibold", corTime(j.time_b).texto)}>
                    {nomeTime(j.time_b)}
                  </span>
                </li>
              ))}
            </ul>
            {pelada.contagem_vitoria === "por_dia" && (
              <p className="mt-2 text-xs text-muted-foreground">
                {tr(
                  "Nessa pelada a vitória individual vale pelo resultado do dia: só o time campeão leva.",
                )}
              </p>
            )}
          </section>
        )}

        {dados.podeGerir && (
          <Button asChild variant="outline" className="w-full">
            <Link to="/pelada/$id/placar" params={{ id }}>
              <Pencil className="mr-2 size-4" /> {tr("Editar gols e assistências")}
            </Link>
          </Button>
        )}

        {pelada.crew_id && (
          <Button asChild variant="outline" className="w-full">
            <Link to="/turma/$id" params={{ id: pelada.crew_id }}>
              <Trophy className="mr-2 size-4" /> {tr("Ver ranking da turma")}
            </Link>
          </Button>
        )}
      </div>

      <div className="sticky bottom-0 mt-auto border-t border-border bg-card p-4 pb-[max(var(--sa-bottom),1rem)]">
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={compartilharResumo}>
            <Share2 className="mr-2 size-4" /> {tr("Texto")}
          </Button>
          <Button className="flex-[2]" onClick={() => setFolhaPoster(true)}>
            <ImageIcon className="mr-2 size-4" /> {tr("Compartilhar pôster")}
          </Button>
        </div>
        <Button asChild variant="ghost" className="mt-2 w-full">
          <Link to="/" replace>
            <House className="mr-2 size-4" /> {tr("Voltar ao início")}
          </Link>
        </Button>
      </div>

      {folhaPoster && (
        <FolhaPoster
          dados={dadosDoPoster}
          nomeDoArquivo={`goating-${pelada.data}.png`}
          matchId={dados.podeGerir || elenco.some((j) => j.userId === userId) ? id : undefined}
          onFechar={() => setFolhaPoster(false)}
        />
      )}
    </div>
  );
}
