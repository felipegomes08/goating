import { useState } from "react";
import { useTutorial, type Tutorial } from "@/hooks/use-tutorial";
import { Tour, type PassoDoTour } from "@/components/goating/tutorial/tour";
import { tr } from "@/lib/idioma";

/** Mostra um tour uma vez só: some ao pular ou concluir e fica marcado no perfil. */
function TourUmaVez({ nome, passos }: { nome: Tutorial; passos: PassoDoTour[] }) {
  const tutorial = useTutorial();
  const [fechado, setFechado] = useState(false);
  // o de início vem antes: os balões da pelada esperam ele acabar
  if (fechado || !tutorial.falta(nome) || tutorial.falta("inicio")) return null;
  return (
    <Tour
      passos={passos}
      onFim={() => {
        setFechado(true);
        void tutorial.marcarVisto(nome);
      }}
    />
  );
}

/** Primeira vez numa pelada que eu organizo: confirmados, convite, lista, times e o placar. */
export function TourDaPelada() {
  return (
    <TourUmaVez
      nome="pelada"
      passos={[
        {
          alvo: "pelada-confirmados",
          titulo: tr("Quem vai"),
          texto: tr(
            "Aqui a galera confirma presença pelo app. Quem pede pra entrar aparece em cima, pra você aprovar.",
          ),
        },
        {
          alvo: "pelada-convite",
          titulo: tr("Chame a galera"),
          texto: tr("Copie o link e mande no grupo: quem abre já confirma na pelada."),
        },
        {
          alvo: "pelada-lista-chat",
          titulo: tr("Lista no chat da turma"),
          texto: tr("Manda a lista de presença no chat da turma, e cada um toca pra dizer se vai."),
        },
        {
          alvo: "pelada-acoes",
          destaque: true,
          titulo: tr("Na hora do jogo, é aqui ⚽"),
          texto: (
            <>
              {tr("Em")} <b>{tr("Jogadores e times")}</b>{" "}
              {tr(
                "você coloca quem vai (dá pra colar a lista do WhatsApp, que o Goating entende sozinho) e sorteia times equilibrados. Depois toque em",
              )}{" "}
              <b>{tr("Iniciar partida")}</b>
              {tr(": abre o placar, você marca gol e assistência, e todo mundo acompanha")}{" "}
              <b>{tr("ao vivo")}</b> {tr("pelo celular.")}
            </>
          ),
        },
      ]}
    />
  );
}

/** Primeira vez marcando o placar: relógio, gols e lances, encerrar o jogo. */
export function TourDoPlacar() {
  return (
    <TourUmaVez
      nome="placar"
      passos={[
        {
          alvo: "placar-relogio",
          titulo: tr("Placar e relógio"),
          texto: tr(
            "Inicie o tempo aqui. Enquanto você marca, a galera vê esse placar ao vivo no celular dela.",
          ),
        },
        {
          alvo: "placar-jogadores",
          titulo: tr("Marque os gols"),
          texto: tr(
            "Toque no nome de quem fez o gol. O + do lado marca assistência, defesa épica e cartão.",
          ),
        },
        {
          alvo: "placar-encerrar",
          titulo: tr("Fim de jogo"),
          texto: tr(
            "Acabou o tempo (ou bateu o limite de gols)? Encerre o jogo e comece o próximo. No fim do dia, finalize a pelada pra contar no ranking.",
          ),
        },
      ]}
    />
  );
}
