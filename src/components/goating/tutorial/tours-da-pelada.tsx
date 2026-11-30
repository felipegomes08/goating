import { useState } from "react";
import { useTutorial, type Tutorial } from "@/hooks/use-tutorial";
import { Tour, type PassoDoTour } from "@/components/goating/tutorial/tour";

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
          titulo: "Quem vai",
          texto:
            "Aqui a galera confirma presença pelo app. Quem pede pra entrar aparece em cima, pra você aprovar.",
        },
        {
          alvo: "pelada-convite",
          titulo: "Chame a galera",
          texto: "Copie o link e mande no grupo: quem abre já confirma na pelada.",
        },
        {
          alvo: "pelada-lista-chat",
          titulo: "Lista no chat da turma",
          texto: "Manda a lista de presença no chat da turma, e cada um toca pra dizer se vai.",
        },
        {
          alvo: "pelada-acoes",
          destaque: true,
          titulo: "Na hora do jogo, é aqui ⚽",
          texto: (
            <>
              Em <b>Jogadores e times</b> você coloca quem vai (dá pra colar a lista do WhatsApp,
              que o Goating entende sozinho) e sorteia times equilibrados. Depois toque em{" "}
              <b>Iniciar partida</b>: abre o placar, você marca gol e assistência, e todo mundo
              acompanha <b>ao vivo</b> pelo celular.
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
          titulo: "Placar e relógio",
          texto:
            "Inicie o tempo aqui. Enquanto você marca, a galera vê esse placar ao vivo no celular dela.",
        },
        {
          alvo: "placar-jogadores",
          titulo: "Marque os gols",
          texto:
            "Toque no nome de quem fez o gol. O + do lado marca assistência, defesa épica e cartão.",
        },
        {
          alvo: "placar-encerrar",
          titulo: "Fim de jogo",
          texto:
            "Acabou o tempo (ou bateu o limite de gols)? Encerre o jogo e comece o próximo. No fim do dia, finalize a pelada pra contar no ranking.",
        },
      ]}
    />
  );
}
