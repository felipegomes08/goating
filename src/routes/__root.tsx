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
import { useEffect, type ReactNode } from "react";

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

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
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
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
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
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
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
    <html lang="pt-BR">
      <head>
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
      <AvisoDeVersao />
      <TutorialDeInicio />
      <LinksNoApp />
      <Outlet />
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
