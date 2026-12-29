import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronRight, Users } from "lucide-react";
import type { TurmaDaCidade } from "@/hooks/use-turmas";
import { urlDaFotoDaTurma } from "@/lib/foto-turma";
import { cn } from "@/lib/utils";
import { diaCurto, umaCasa } from "@/lib/formato";
import { tr } from "@/lib/idioma";

/** "hoje", "amanhã", "sáb, 06/12" */
function dia(data: string) {
  const d = new Date(`${data}T12:00:00`);
  const hoje = new Date();
  hoje.setHours(12, 0, 0, 0);
  const distancia = Math.round((d.getTime() - hoje.getTime()) / 86_400_000);
  if (distancia === 0) return tr("hoje");
  if (distancia === 1) return tr("amanhã");
  return diaCurto(d);
}

/** "hoje", "ontem", "há 3 dias" */
function haQuanto(data: string) {
  const d = new Date(`${data}T12:00:00`);
  const hoje = new Date();
  hoje.setHours(12, 0, 0, 0);
  const dias = Math.round((hoje.getTime() - d.getTime()) / 86_400_000);
  return dias <= 0 ? tr("hoje") : dias === 1 ? tr("ontem") : tr("há {{dias}} dias", { dias });
}

function Inicial({ nome, foto }: { nome: string; foto: string | null }) {
  return (
    <span className="flex size-6 items-center justify-center overflow-hidden rounded-full border-2 border-card bg-primary text-[10px] font-extrabold text-mint">
      {foto ? (
        <img src={foto} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        (nome.trim()[0] ?? "?").toUpperCase()
      )}
    </span>
  );
}

/**
 * Turma da cidade que eu ainda não participo: quem eu sigo está nela (o motivo pra pedir pra
 * entrar) ou, sem ninguém, quando foi a última / é a próxima pelada.
 */
export function CartaoTurmaDaCidade({ turma }: { turma: TurmaDaCidade }) {
  const escudo = urlDaFotoDaTurma(turma.escudo_url);
  const [primeiro] = turma.seguidos;
  const outros = Number(turma.seguidos_total) - 1;

  return (
    <Link
      to="/turma/$id"
      params={{ id: turma.crew_id }}
      className="block rounded-3xl bg-card p-4 shadow-[var(--shadow-card)] transition-transform active:scale-[0.98]"
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center overflow-hidden bg-primary",
            escudo ? "rounded-full" : "rounded-2xl",
          )}
        >
          {escudo ? (
            <img src={escudo} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            <Users className="size-5 text-mint" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-extrabold text-foreground">{turma.nome}</p>
          <p className="text-xs text-muted-foreground">
            {turma.nota !== null && (
              <span className="font-bold text-foreground">★ {umaCasa(Number(turma.nota))} · </span>
            )}
            {turma.membros} {Number(turma.membros) === 1 ? tr("jogador") : tr("jogadores")}
            {turma.aceita_pedidos && (
              <span className="font-semibold text-primary"> {tr("· aceita pedidos")}</span>
            )}
          </p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      </div>

      {primeiro ? (
        <p className="mt-3 flex items-center gap-2 rounded-2xl bg-mint-soft px-3 py-2 text-xs text-primary">
          <span className="flex shrink-0 -space-x-2">
            {turma.seguidos.map((s, i) => (
              <Inicial key={i} nome={s.nome} foto={s.fotoUrl} />
            ))}
          </span>
          <span className="min-w-0">
            <span className="font-extrabold">{primeiro.nome.split(" ")[0]}</span>
            {outros > 0
              ? tr(" e mais {{outros}} que você segue estão aqui", { outros })
              : tr(" que você segue está aqui")}
          </span>
        </p>
      ) : (
        <p className="mt-3 flex items-center gap-2 rounded-2xl bg-secondary/60 px-3 py-2 text-xs font-semibold text-muted-foreground">
          <CalendarDays className="size-4 shrink-0" />
          {turma.proxima_pelada
            ? tr("Próxima pelada: {{proxima_pelada}}", {
                proxima_pelada: dia(turma.proxima_pelada),
              })
            : turma.ultima_pelada
              ? tr("Última pelada {{ultima_pelada}}", {
                  ultima_pelada: haQuanto(turma.ultima_pelada),
                })
              : tr("Turma nova na cidade")}
        </p>
      )}
    </Link>
  );
}
