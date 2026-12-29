import { useEffect, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { PlayCircle } from "lucide-react";
import { useSession, usePerfil } from "@/hooks/use-session";
import { useTutorial } from "@/hooks/use-tutorial";
import { cadastroCompleto } from "@/lib/cadastro";
import { GoatingLogo } from "@/components/goating/logo";
import { Tour, type PassoDoTour } from "@/components/goating/tutorial/tour";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/idioma";

/** o aviso de versão nova está na tela: o tour espera ele fechar */
const avisoDeVersaoAberto = () =>
  !!document.querySelector(`[role="dialog"][aria-label="${tr("Nova versão disponível")}"]`);

/**
 * Tour de boas-vindas na primeira vez que a pessoa chega no feed: passa pelo feed, campeonatos,
 * turmas, criar pelada, ranking e perfil, e no fim oferece a demonstração do placar ao vivo.
 */
export function TutorialDeInicio() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { userId } = useSession();
  const { data: perfil } = usePerfil(userId);
  const tutorial = useTutorial();
  const [rodando, setRodando] = useState(false);
  const [comecou, setComecou] = useState(false);

  const pode =
    !!perfil && !perfil.eh_convidado && cadastroCompleto(perfil) && tutorial.falta("inicio");

  // começa no feed, depois que o aviso de versão (se tiver) fechar
  useEffect(() => {
    if (!pode || rodando || pathname !== "/") return;
    const relogio = setInterval(() => {
      if (!avisoDeVersaoAberto()) {
        clearInterval(relogio);
        setRodando(true);
      }
    }, 500);
    return () => clearInterval(relogio);
  }, [pode, rodando, pathname]);

  if (!rodando || !perfil) return null;

  const primeiroNome = perfil.nome_exibicao?.split(" ")[0] ?? "craque";

  function encerrar() {
    setRodando(false);
    setComecou(false);
    void tutorial.marcarVisto("inicio");
  }

  if (!comecou) {
    return (
      <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[rgba(5,20,15,0.72)] sm:items-center">
        <div
          role="dialog"
          aria-label={tr("Boas-vindas ao Goating")}
          className="w-full max-w-[420px] space-y-4 rounded-t-3xl bg-card p-6 pb-[max(var(--sa-bottom),1.5rem)] text-center sm:rounded-3xl"
        >
          <span className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-primary">
            <GoatingLogo iconTone="light" />
          </span>
          <div>
            <h2 className="text-xl font-extrabold text-foreground">
              {tr("Bem-vindo ao Goating, {{primeiroNome}}! ⚽", { primeiroNome })}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {tr(
                "Em 1 minutinho eu te mostro como tudo funciona: peladas, turmas, placar ao vivo e a sua cartinha.",
              )}
            </p>
          </div>
          <Button className="w-full" size="lg" onClick={() => setComecou(true)}>
            {tr("Bora!")}
          </Button>
          <button
            type="button"
            onClick={encerrar}
            className="w-full py-1 text-sm font-semibold text-muted-foreground"
          >
            {tr("Pular o tutorial")}
          </button>
        </div>
      </div>
    );
  }

  const passos: PassoDoTour[] = [
    {
      rota: "/",
      alvo: "feed",
      titulo: tr("As peladas da sua cidade"),
      texto: tr(
        "Aqui aparecem as peladas dos próximos dias. Toque numa pra ver quem vai e pedir pra entrar: o organizador aprova.",
      ),
    },
    {
      rota: "/",
      alvo: "seletor-secao",
      titulo: tr("Peladas, Galera e Campeonatos"),
      texto: tr(
        "Toque aqui pra trocar. Na Galera, o pessoal posta o resumo da pelada, o MVP e a cartinha e reage com 🔥🧊😮👍. Campeonatos vêm em breve.",
      ),
    },
    {
      rota: "/",
      alvo: "stories",
      titulo: tr("Stories de 24h"),
      texto: tr(
        'Nas bolinhas ficam os stories de quem você segue. O seu você posta na hora de compartilhar uma arte: é só marcar "Postar também no Goating".',
      ),
    },
    {
      rota: "/",
      alvo: "nav-turmas",
      tocar: true,
      titulo: tr("Agora as turmas"),
      texto: tr("Toque em Turmas pra ver."),
    },
    {
      rota: "/turmas",
      alvo: "criar-turma",
      titulo: tr("Turma é o grupo da sua pelada"),
      texto: tr(
        "Como o grupo do WhatsApp, só que com chat, lista de presença, placar, ranking, liga e os destaques do mês. Crie a da sua galera ou peça pra entrar numa da cidade.",
      ),
    },
    {
      rota: "/turmas",
      alvo: "nav-criar",
      tocar: true,
      titulo: tr("Marcar uma pelada"),
      texto: tr("É no + aqui embaixo que você cria uma pelada. Toque nele."),
    },
    {
      ir: { to: "/criar" },
      alvo: "criar-pelada",
      titulo: tr("Marcar uma pelada"),
      texto: tr(
        "Aqui você escolhe dia, hora, local e vagas. Agende pra depois ou comece agora, avulsa ou dentro da turma. A galera confirma presença pelo app.",
      ),
    },
    {
      // a tela de criar não tem a barra de baixo: volta pras turmas pra mostrar onde tocar
      ir: { to: "/turmas" },
      alvo: "nav-ranking",
      tocar: true,
      titulo: tr("Ranking"),
      texto: tr("Agora toque em Ranking, na barra de baixo."),
    },
    {
      ir: { to: "/ranking", search: { aba: "cidade" } },
      alvo: "ranking-ordem",
      titulo: tr("Ranking"),
      texto: tr(
        "Quem manda na cidade: XP de cada jogador, ou pelo overall da cartinha, com filtro por posição. Cada pelada jogada e cada nota que você recebe contam.",
      ),
    },
    {
      rota: "/ranking",
      alvo: "nav-perfil",
      tocar: true,
      titulo: tr("Seu perfil"),
      texto: tr("Por último, toque em Perfil."),
    },
    {
      ir: { to: "/perfil" },
      alvo: "perfil-carta",
      titulo: tr("Sua cartinha"),
      texto: tr(
        "Essa é a sua carta de jogador. Ela evolui a cada pelada com as notas da galera, e sobe de nível com o XP.",
      ),
    },
    {
      titulo: tr("Pronto pra jogar! 🐐"),
      texto: tr(
        "O mais legal vem na hora do jogo: o placar ao vivo, que todo mundo acompanha pelo celular. Quer ver como funciona?",
      ),
      acoes: (fim) => (
        <div className="space-y-2">
          <Button
            className="w-full"
            onClick={() => {
              fim();
              void navigate({ to: "/tutorial/placar" });
            }}
          >
            <PlayCircle className="mr-2 size-4" /> {tr("Ver o placar ao vivo")}
          </Button>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              fim();
              void navigate({ to: "/" });
            }}
          >
            {tr("Bora jogar")}
          </Button>
        </div>
      ),
    },
  ];

  return <Tour passos={passos} onFim={encerrar} />;
}
