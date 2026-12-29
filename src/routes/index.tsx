import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  Flag,
  Loader2,
  MapPin,
  Plane,
  Trophy,
  Users,
} from "lucide-react";
import { useSession, usePerfil } from "@/hooks/use-session";
import { DIAS_NO_FEED, useCidadeDoFeed, useFeed } from "@/hooks/use-feed";
import { useRolou } from "@/hooks/use-rolou";
import { GoatingLogo } from "@/components/goating/logo";
import { Apresentacao } from "@/components/goating/apresentacao";
import { Sino } from "@/components/goating/sino";
import { BottomNav } from "@/components/goating/bottom-nav";
import { PuxarParaAtualizar } from "@/components/goating/puxar-para-atualizar";
import { Segmentos, classeSegmento } from "@/components/goating/titulo-grande";
import { MatchCard } from "@/components/goating/match-card";
import { AvisosDeAvaliacao, pendentesDeAvaliacao } from "@/components/goating/aviso-avaliacao";
import { EmBreve } from "@/components/goating/em-breve";
import { StoriesDoFeed } from "@/components/goating/feed/stories-do-feed";
import { CartaoPublicacao } from "@/components/goating/feed/cartao-publicacao";
import { marcarGaleraVista, useFeedDaGalera, useTemPostNovo } from "@/hooks/use-publicacoes";
import { CidadeCombobox } from "@/components/goating/cidade-combobox";
import { CardDaRetrospectiva } from "@/components/goating/card-da-retrospectiva";
import { epocaDeRetrospectiva } from "@/lib/retrospectiva/dados";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

type Aba = "proximas" | "finalizadas";
/** as seções do feed: as peladas (padrão), a Galera (posts) e os campeonatos (em breve) */
type Secao = "peladas" | "galera" | "campeonatos";

export const Route = createFileRoute("/")({
  ssr: false,
  validateSearch: (
    search: Record<string, unknown>,
  ): { aba?: Aba | undefined; secao?: Secao | undefined } => ({
    aba:
      search["aba"] === "finalizadas" || search["aba"] === "proximas" ? search["aba"] : undefined,
    secao:
      search["secao"] === "campeonatos" || search["secao"] === "galera"
        ? search["secao"]
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: tr("Goating · Peladas de futebol na sua cidade") },
      {
        name: "description",
        content:
          "Encontre peladas perto de você, entre em campo e evolua sua cartinha de jogador a cada avaliação.",
      },
      { property: "og:title", content: "Goating · Peladas na sua cidade" },
      {
        property: "og:description",
        content: "A rede social do futebol amador: organize peladas, jogue e suba de tier.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Feed,
});

function Feed() {
  const navigate = useNavigate();
  const { aba: abaDaUrl, secao } = useSearch({ from: "/" });
  const vendoCampeonatos = secao === "campeonatos";
  const vendoGalera = secao === "galera";
  const vendoPeladas = !vendoCampeonatos && !vendoGalera;
  const { userId, carregando } = useSession();
  const { data: perfil, isLoading: carregandoPerfil } = usePerfil(userId);

  // a cidade do feed pode ser outra (viagem): só aqui, o perfil continua com a dele
  const cidadeDoPerfil = perfil?.cidade ?? null;
  const { cidade, outra, trocar, voltar } = useCidadeDoFeed(cidadeDoPerfil);
  const feed = useFeed(carregandoPerfil ? null : userId, cidade, outra);
  const rolou = useRolou();
  // o topo encolhe ao rolar; em lista curta isso deixava a página sem rolagem, ela voltava pro
  // topo, o topo crescia de novo e ficava tremendo. Um espaço no fim repõe a altura que sumiu.
  const topo = useRef<HTMLDivElement>(null);
  const alturaCheia = useRef(0);
  const [repor, setRepor] = useState(0);
  useEffect(() => {
    const el = topo.current;
    if (!el) return;
    const medir = () => {
      const altura = el.offsetHeight;
      if (!rolou) {
        alturaCheia.current = altura;
        setRepor(0);
      } else setRepor(Math.max(0, alturaCheia.current - altura));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [rolou]);

  // bolinha de post novo na Galera; abrir (e sair de) a seção conta como "vi tudo"
  const temPostNovo = useTemPostNovo(userId) && !vendoGalera;
  useEffect(() => {
    if (!vendoGalera) return;
    marcarGaleraVista();
    return marcarGaleraVista;
  }, [vendoGalera]);
  // sem aba escolhida: quem tem avaliação pendente já cai nas finalizadas, pra não esquecer
  // (vendo outra cidade, começa sempre nas próximas de lá)
  const aba: Aba = abaDaUrl ?? (!outra && feed.data?.temPendencia ? "finalizadas" : "proximas");

  // a busca saiu do feed por enquanto (pouco usada); a lista é a da aba inteira
  // vendo outra cidade (viagem): as próximas são só as de lá, nem as minhas daqui aparecem
  const lista =
    (aba === "finalizadas"
      ? feed.data?.finalizadas
      : outra
        ? feed.data?.proximas.filter((p) => p.cidade === cidade)
        : feed.data?.proximas) ?? [];
  const aAvaliar = feed.data?.aAvaliar ?? 0;
  // em "Próximas" a pelada que falta avaliar fica fixa no topo (nas finalizadas ela já vem primeiro)
  const faltaAvaliar =
    aba === "proximas" && !outra ? pendentesDeAvaliacao(feed.data?.finalizadas ?? []) : [];

  // quem não entrou vê a apresentação do app (o que é, entrar, política de privacidade)
  if (!carregando && !userId) return <Apresentacao />;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background">
      {/* cabeçalho, stories e abas ficam presos no topo; ao rolar, encolhem (stories menores, sem o título) */}
      <div ref={topo} className="sticky top-[var(--topo)] z-20 rounded-b-3xl bg-primary px-4">
        <header className={cn("transition-all duration-200", rolou ? "pt-2" : "pt-3")}>
          {/* como o Instagram: seção à esquerda, logo no meio, avisos à direita */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <SeletorDeSecao secao={secao ?? "peladas"} temPostNovo={temPostNovo} />
            <GoatingLogo size={26} withWordmark iconTone="light" wordmarkTone="dark" />
            <div className="flex justify-end">
              <Sino />
            </div>
          </div>
          {userId && (
            <StoriesDoFeed
              userId={userId}
              nome={perfil?.nome_exibicao ?? ""}
              fotoCaminho={perfil?.foto_url}
              compacto={rolou}
            />
          )}
        </header>

        <div className={cn(vendoPeladas ? "pt-1 pb-3" : "pb-2")}>
          {vendoPeladas && (
            <>
              {/* o que é essa lista, em uma frase; some ao rolar pra sobrar só as abas */}
              <div
                data-tour="feed"
                className={cn(
                  "space-y-2 overflow-hidden transition-all duration-200",
                  rolou ? "max-h-0 opacity-0" : "mb-2.5 max-h-24 opacity-100",
                )}
              >
                <div className="flex items-center gap-2">
                  <h1 className="flex min-w-0 items-center gap-1.5 text-base leading-tight font-extrabold text-primary-foreground">
                    {cidade ? (
                      <>
                        <MapPin className="size-4 shrink-0 text-mint" />
                        <span className="truncate">{tr("Peladas em {{cidade}}", { cidade })}</span>
                      </>
                    ) : (
                      tr("Suas peladas")
                    )}
                  </h1>
                  {cidade && (
                    <CidadeCombobox
                      value={cidade}
                      onChange={trocar}
                      gatilho={
                        <button
                          type="button"
                          className="shrink-0 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-bold text-primary-foreground active:scale-95"
                        >
                          {tr("Trocar")}
                        </button>
                      }
                    />
                  )}
                </div>
                {outra && cidadeDoPerfil && (
                  <button
                    type="button"
                    onClick={voltar}
                    className="flex max-w-full items-center gap-1.5 rounded-full bg-tier-ouro/20 px-2.5 py-1 text-[11px] font-bold text-primary-foreground active:scale-95"
                  >
                    <Plane className="size-3.5 shrink-0 text-tier-ouro" />
                    <span className="truncate">
                      {tr("Visitando · voltar pra {{cidadeDoPerfil}}", { cidadeDoPerfil })}
                    </span>
                  </button>
                )}
              </div>
              <Segmentos colunas={2}>
                {(
                  [
                    ["proximas", tr("Próximas")],
                    ["finalizadas", tr("Finalizadas")],
                  ] as const
                ).map(([a, rotulo]) => (
                  <Link
                    key={a}
                    to="/"
                    // a escolha vai pra URL nos dois casos: tocar em "Próximas" tem que valer
                    search={{ aba: a }}
                    replace
                    className={classeSegmento(aba === a)}
                  >
                    {rotulo}
                    {a === "finalizadas" && aAvaliar > 0 && !outra && (
                      <span className="ml-1.5 rounded-full bg-tier-ouro px-1.5 py-px text-[10px] font-extrabold text-primary">
                        {aAvaliar}
                      </span>
                    )}
                  </Link>
                ))}
              </Segmentos>
            </>
          )}
        </div>
      </div>

      <main className="flex-1 space-y-3 px-4 py-4">
        {vendoPeladas && <AvisosDeAvaliacao peladas={faltaAvaliar} />}
        {/* retrospectiva do ano: de 15/12 até o fim de janeiro, no topo das peladas */}
        {vendoPeladas && userId && epocaDeRetrospectiva() && <CardDaRetrospectiva />}
        {vendoGalera ? (
          <AbaGalera userId={userId} />
        ) : vendoCampeonatos ? (
          <EmBreve
            icone={Trophy}
            titulo={tr("Campeonatos")}
            texto={tr("Torneios entre times da sua cidade, com tabela, chaveamento e artilharia.")}
          />
        ) : carregando || carregandoPerfil || (!!userId && feed.isLoading) ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="h-36 w-full rounded-3xl" />)
        ) : !userId ? (
          <div className="mt-16 text-center">
            <p className="text-sm text-muted-foreground">
              {tr("Entre na sua conta para ver as peladas da sua cidade.")}
            </p>
            <Button asChild className="mt-4">
              <Link to="/auth">{tr("Entrar no Goating")}</Link>
            </Button>
          </div>
        ) : feed.isError ? (
          <Vazio
            icone={<Flag className="size-7 text-primary" strokeWidth={1.8} />}
            titulo={tr("Não conseguimos carregar as peladas")}
            texto={tr("Confere a internet e puxa a tela pra baixo pra tentar de novo.")}
          />
        ) : lista.length === 0 ? (
          aba === "finalizadas" ? (
            <Vazio
              icone={<Flag className="size-7 text-primary" strokeWidth={1.8} />}
              titulo={
                outra
                  ? tr("Nenhuma pelada finalizada em {{cidade}}", { cidade })
                  : tr("Nenhuma pelada finalizada ainda")
              }
              texto={
                outra
                  ? tr("Quando rolar pelada com placar por lá, ela aparece aqui.")
                  : tr("As peladas que você jogar aparecem aqui, com o placar e as avaliações.")
              }
            />
          ) : !cidade ? (
            <div className="mt-12 space-y-3 text-center">
              <p className="text-base font-semibold text-foreground">{tr("Falta só um passo")}</p>
              <p className="text-sm text-muted-foreground">
                {tr("Complete seu cadastro para ver as peladas perto de você.")}
              </p>
              <Button className="mt-2" onClick={() => void navigate({ to: "/perfil" })}>
                {tr("Completar cadastro")}
              </Button>
            </div>
          ) : (
            <Vazio
              icone={<CalendarPlus className="size-7 text-primary" strokeWidth={1.8} />}
              titulo={tr("Nenhuma pelada em {{cidade}} nos próximos {{DIAS_NO_FEED}} dias", {
                cidade,
                DIAS_NO_FEED,
              })}
              texto={
                outra && cidadeDoPerfil
                  ? tr(
                      'Ainda não marcaram pelada lá. Toque em "voltar pra {{cidadeDoPerfil}}" lá em cima pra ver as suas.',
                      { cidadeDoPerfil },
                    )
                  : tr("Toque no + aqui embaixo pra organizar a primeira.")
              }
            />
          )
        ) : (
          lista.map((p) => <MatchCard key={p.id} pelada={p} />)
        )}
      </main>
      {repor > 0 && <div aria-hidden style={{ height: repor }} />}

      <PuxarParaAtualizar />
      <BottomNav />
    </div>
  );
}

const SECOES = [
  { id: "peladas", rotulo: "Peladas", Icone: CalendarDays, texto: "As peladas da sua cidade" },
  { id: "galera", rotulo: "Galera", Icone: Users, texto: "Posts e stories da galera" },
  { id: "campeonatos", rotulo: "Campeonatos", Icone: Trophy, texto: "Em breve" },
] as const;

/** Botãozinho no canto de cima pra trocar entre Peladas, Galera e Campeonatos. */
function SeletorDeSecao({ secao, temPostNovo }: { secao: Secao; temPostNovo: boolean }) {
  const [aberto, setAberto] = useState(false);
  const atual = SECOES.find((x) => x.id === secao) ?? SECOES[0];
  return (
    <div className="relative justify-self-start">
      <button
        type="button"
        data-tour="seletor-secao"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="relative flex items-center gap-1 rounded-full bg-white/12 py-1.5 pr-2 pl-3 text-[13px] font-extrabold text-primary-foreground active:scale-95"
      >
        {tr(atual.rotulo)}
        {temPostNovo && (
          <>
            <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-primary bg-tier-ouro" />
            <span className="sr-only">{tr("(post novo na Galera)")}</span>
          </>
        )}
        <ChevronDown className={cn("size-4 transition-transform", aberto && "rotate-180")} />
      </button>
      {aberto && (
        <>
          <button
            type="button"
            aria-label={tr("Fechar")}
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setAberto(false)}
          />
          <div
            role="menu"
            className="absolute top-full left-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-border bg-card p-1.5 shadow-[var(--shadow-float)]"
          >
            {SECOES.map(({ id, rotulo, Icone, texto }) => (
              <Link
                key={id}
                role="menuitem"
                to="/"
                search={id === "peladas" ? {} : { secao: id }}
                replace
                onClick={() => setAberto(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5",
                  id === secao ? "bg-primary/10" : "active:bg-muted",
                )}
              >
                <Icone className="size-5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
                    {tr(rotulo)}
                    {id === "galera" && temPostNovo && (
                      <span className="rounded-full bg-tier-ouro px-1.5 py-px text-[10px] font-extrabold text-primary">
                        {tr("Novo")}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">{tr(texto)}</span>
                </span>
                {id === secao && <Check className="size-4 text-primary" />}
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Posts de quem eu sigo, os meus e os abertos da cidade, com "carregar mais" no fim. */
function AbaGalera({ userId }: { userId: string | null }) {
  const feed = useFeedDaGalera(userId);
  const posts = feed.data?.pages.flat() ?? [];

  if (feed.isLoading) {
    return [0, 1, 2].map((i) => <Skeleton key={i} className="h-44 w-full rounded-3xl" />);
  }
  if (feed.isError) {
    return (
      <Vazio
        icone={<Users className="size-7 text-primary" strokeWidth={1.8} />}
        titulo={tr("Não conseguimos carregar a Galera")}
        texto={tr("Confere a internet e puxa a tela pra baixo pra tentar de novo.")}
      />
    );
  }
  if (posts.length === 0) {
    return (
      <div className="space-y-4">
        <Vazio
          icone={<Users className="size-7 text-primary" strokeWidth={1.8} />}
          titulo={tr("A Galera ainda está quieta")}
          texto={tr(
            "Siga a galera da pelada ou poste o resumo, o MVP ou a sua cartinha: no botão Postar no Goating, onde você compartilha.",
          )}
        />
        <div className="flex justify-center">
          <Button asChild variant="outline">
            <Link to="/rede" search={{ aba: "seguindo" }}>
              {tr("Encontrar a galera")}
            </Link>
          </Button>
        </div>
      </div>
    );
  }
  return (
    <>
      {posts.map((p) => (
        <CartaoPublicacao key={p.id} p={p} userId={userId} />
      ))}
      {feed.hasNextPage && (
        <Button
          variant="outline"
          className="w-full"
          disabled={feed.isFetchingNextPage}
          onClick={() => void feed.fetchNextPage()}
        >
          {feed.isFetchingNextPage && <Loader2 className="mr-2 size-4 animate-spin" />}
          {tr("Carregar mais")}
        </Button>
      )}
    </>
  );
}

function Vazio({ icone, titulo, texto }: { icone: ReactNode; titulo: string; texto: string }) {
  return (
    <div className="mt-12 flex flex-col items-center px-6 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-mint-soft">
        {icone}
      </span>
      <p className="mt-4 text-base font-semibold text-foreground">{titulo}</p>
      <p className="mt-1 text-sm text-muted-foreground">{texto}</p>
    </div>
  );
}
