import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { noApp } from "@/lib/nativo";
import { tr } from "@/lib/idioma";

/** Onde atualizar: abre direto o app da loja (o WebView passa esses links pro sistema). */
const LOJA = {
  ios: "itms-apps://apps.apple.com/app/id6829370272",
  android: "market://details?id=br.com.goating.app",
};

/** Depois de "Depois", não volta enquanto a pessoa só foi ali (compartilhar, abrir a loja). */
const PAUSA_MS = 10 * 60_000;

/** -1 se a < b, 0 se iguais, 1 se a > b ("1.0.2" contra "1.0.10"). */
export function compararVersoes(a: string, b: string) {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

type Versoes = { versao_atual: string; versao_minima: string };

/**
 * No app do celular: se a loja já tem uma versão mais nova que a instalada, mostra o aviso com o
 * botão pra atualizar. Aparece toda vez que o app abre (ou volta do fundo) até a pessoa atualizar;
 * "Depois" só fecha por agora. Abaixo da versão mínima não fecha.
 * A versão da loja vem da tabela versoes_do_app (atualizada quando a versão nova vai pro ar).
 */
export function AvisoDeVersao() {
  const [aviso, setAviso] = useState<{ nova: string; obrigatoria: boolean } | null>(null);
  const plataforma = Capacitor.getPlatform() === "ios" ? "ios" : "android";

  const fechadoEm = useRef(0);

  useEffect(() => {
    if (!noApp()) return;
    let cancelado = false;
    let tirarOuvinte: (() => void) | undefined;

    async function conferir() {
      try {
        const { App } = await import("@capacitor/app");
        const [{ version }, { data }] = await Promise.all([
          App.getInfo(),
          supabase
            .from("versoes_do_app" as never)
            .select("versao_atual, versao_minima")
            .eq("plataforma", plataforma)
            .maybeSingle<Versoes>(),
        ]);
        if (cancelado || !data || compararVersoes(version, data.versao_atual) >= 0) return;
        const obrigatoria = compararVersoes(version, data.versao_minima) < 0;
        if (!obrigatoria && Date.now() - fechadoEm.current < PAUSA_MS) return;
        setAviso({ nova: data.versao_atual, obrigatoria });
      } catch {
        // sem internet ou sem resposta: tenta de novo na próxima abertura
      }
    }

    void conferir();
    // voltou do fundo: confere de novo
    void import("@capacitor/app").then(async ({ App }) => {
      const ouvinte = await App.addListener("resume", () => void conferir());
      if (cancelado) void ouvinte.remove();
      else tirarOuvinte = () => void ouvinte.remove();
    });
    return () => {
      cancelado = true;
      tirarOuvinte?.();
    };
  }, [plataforma]);

  if (!aviso) return null;

  function depois() {
    fechadoEm.current = Date.now();
    setAviso(null);
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50">
      <div
        role="dialog"
        aria-label={tr("Nova versão disponível")}
        className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-5 pb-[max(var(--sa-bottom),1.5rem)] text-center"
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-mint-soft">
          <Download className="size-6 text-primary" />
        </span>
        <h2 className="text-lg font-extrabold text-foreground">{tr("Nova versão disponível")}</h2>
        <p className="text-sm text-muted-foreground">
          {aviso.obrigatoria
            ? tr("Essa versão do Goating parou de funcionar. Atualiza pra continuar usando.")
            : tr("O Goating {{nova}} já está na {{app}}, com correções e novidades.", {
                nova: aviso.nova,
                app: plataforma === "ios" ? "App Store" : "Google Play",
              })}
        </p>
        <Button className="w-full" onClick={() => (window.location.href = LOJA[plataforma])}>
          {tr("Atualizar agora")}
        </Button>
        {!aviso.obrigatoria && (
          <Button variant="ghost" className="w-full" onClick={depois}>
            {tr("Depois")}
          </Button>
        )}
      </div>
    </div>
  );
}
