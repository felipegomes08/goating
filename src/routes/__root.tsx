import "@/lib/polyfills";
import { AvisoDeVersao } from "@/components/goating/aviso-de-versao";
import { TutorialDeInicio } from "@/components/goating/tutorial/tutorial-de-inicio";
import { LinksNoApp } from "@/components/goating/links-no-app";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { RecuperacaoRedirect } from "@/components/goating/recuperacao-redirect";
import { SessaoValida } from "@/components/goating/sessao-valida";
import { PushNoCelular } from "@/components/goating/push-no-celular";
import { DestinoPendente } from "@/components/goating/destino-pendente";
import { FotoDoGoogle } from "@/components/goating/foto-do-google";
import { CadastroObrigatorio } from "@/components/goating/cadastro-obrigatorio";
import { ChatAoVivo } from "@/components/goating/chat/chat-ao-vivo";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { iniciarApp, noApp } from "@/lib/nativo";
import {
  CHAVE_DO_IDIOMA,
  aoTrocarIdioma,
  idiomaAtual,
  idiomaPreferido,
  tr,
  trocarIdioma,
} from "@/lib/idioma";

/**
 * Quem usa o app em outro idioma não vê o português piscar: a página que vem do servidor fica
 * escondida até as traduções chegarem (RootComponent mostra). O tempo é a garantia de aparecer.
 */
const ESCONDER_ATE_TRADUZIR = `try{var i=localStorage.getItem("${CHAVE_DO_IDIOMA}")||(navigator.language||"pt").slice(0,2).toLowerCase();if(i!=="pt"&&!/bot|crawl|spider/i.test(navigator.userAgent)){var s=document.documentElement.style;s.visibility="hidden";setTimeout(function(){s.visibility=""},3000)}}catch(e){}`;

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">
          {tr("Página não encontrada")}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {tr("Essa página não existe ou mudou de lugar.")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tr("Ir pro início")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {tr("Essa página não abriu")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {tr("Deu um problema do nosso lado. Tenta de novo ou volta pro início.")}
        </p>
        {/* no app de celular não dá pra abrir o console: o erro aparece aqui pra ser mandado */}
        {noApp() && (
          <p className="mt-3 text-xs break-words text-muted-foreground/80 select-text">
            {error instanceof Error ? `${error.name}: ${error.message}` : String(error)}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tr("Tentar de novo")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {tr("Ir pro início")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Goating · Rede social do futebol amador" },
      {
        name: "description",
        content: "Organize peladas, jogue com a galera da sua cidade e evolua sua cartinha.",
      },
      { name: "author", content: "Goating" },
      { property: "og:title", content: "Goating" },
      {
        property: "og:description",
        content: "Organize peladas, jogue com a galera da sua cidade e evolua sua cartinha.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ESCONDER_ATE_TRADUZIR }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const idioma = useSyncExternalStore(aoTrocarIdioma, idiomaAtual, () => "pt" as const);

  // a página chega em português; se o idioma da pessoa for outro, troca assim que abre
  useEffect(() => {
    trocarIdioma(idiomaPreferido())
      .catch(() => {
        // sem internet pra baixar as traduções: segue em português
      })
      .finally(() => {
        document.documentElement.style.visibility = "";
      });
  }, []);

  // o título da aba também muda
  useEffect(() => aoTrocarIdioma(() => void router.invalidate()), [router]);

  // dentro do app de celular: barra de status e botão "voltar" do Android (no navegador não faz nada)
  useEffect(() => {
    void iniciarApp();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <RecuperacaoRedirect />
      <SessaoValida />
      <PushNoCelular />
      <DestinoPendente />
      <FotoDoGoogle />
      <CadastroObrigatorio />
      <ChatAoVivo />
      <LinksNoApp />
      {/* trocar o idioma monta as telas de novo, já com os textos nele */}
      <Fragment key={idioma}>
        <AvisoDeVersao />
        <TutorialDeInicio />
        <Outlet />
      </Fragment>
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
