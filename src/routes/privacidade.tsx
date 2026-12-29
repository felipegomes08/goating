import type { ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useVoltar } from "@/hooks/use-voltar";
import { POLITICA } from "@/idiomas/privacidade";
import { idiomaAtual } from "@/lib/idioma";

/** E-mail de contato sobre dados pessoais (provisório: trocar quando existir um do Goating). Vazio esconde o trecho. */
const CONTATO: string = "felipecgomes02@gmail.com";

// renderizada no servidor (sem ssr: false): o Google confere este texto na verificação do login
export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: `${POLITICA[idiomaAtual()].titulo} · Goating` },
      {
        name: "description",
        content: "Quais dados o Goating guarda, pra que usa e como excluir sua conta.",
      },
    ],
  }),
  component: Privacidade,
});

function Privacidade() {
  const navigate = useNavigate();
  const voltar = useVoltar(() => void navigate({ to: "/" }));
  const p = POLITICA[idiomaAtual()];

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <header className="rounded-b-3xl bg-primary px-4 pt-4 pb-5">
        <button type="button" aria-label={p.voltar} onClick={voltar}>
          <ArrowLeft className="size-5 text-primary-foreground" />
        </button>
        <h1 className="mt-3 text-2xl font-extrabold text-primary-foreground">{p.titulo}</h1>
        <p className="mt-1 text-sm text-mint">{p.atualizada}</p>
      </header>

      <main className="space-y-5 p-4 pb-10 text-sm leading-relaxed text-foreground">
        {p.vale && <p className="rounded-2xl bg-secondary p-3 text-xs">{p.vale}</p>}
        <p>{p.intro}</p>

        {p.secoes.map((s) => (
          <Secao key={s.titulo} titulo={s.titulo}>
            {typeof s.texto === "string" ? (
              <p>{comNegrito(s.texto)}</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-5">
                {s.texto.map((item) => (
                  <li key={item}>{comNegrito(item)}</li>
                ))}
              </ul>
            )}
          </Secao>
        ))}

        {CONTATO && (
          <Secao titulo={p.contato.titulo}>
            <p>
              {p.contato.texto}{" "}
              <a href={`mailto:${CONTATO}`} className="font-semibold text-primary underline">
                {CONTATO}
              </a>
              .
            </p>
          </Secao>
        )}
      </main>
    </div>
  );
}

/** `**assim**` vira negrito. */
const comNegrito = (texto: string) =>
  texto.split("**").map((parte, i) => (i % 2 ? <strong key={i}>{parte}</strong> : parte));

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-extrabold text-foreground">{titulo}</h2>
      {children}
    </section>
  );
}
