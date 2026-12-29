import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { gerarCartao, type DadosDoCartao } from "@/lib/placar/cartao-perfil";
import { compartilharImagem } from "@/lib/placar/poster";
import type { PublicacaoNova } from "@/lib/feed/publicacao";
import { CaixasNoGoating } from "@/components/goating/feed/tambem-no-goating";
import { useTambemNoGoating } from "@/hooks/use-tambem-no-goating";
import { tr } from "@/lib/idioma";

/**
 * Folha de compartilhar um cartão: mostra a imagem pronta e manda pro grupo.
 * Recebe os dados do cartão do perfil, ou `gerar` pra qualquer outro cartão (o do MVP).
 */
export function FolhaCartao({
  dados,
  gerar,
  titulo = tr("Seu cartão"),
  nomeDoArquivo,
  onFechar,
  noGoating,
}: (
  { dados: DadosDoCartao; gerar?: undefined } | { dados?: undefined; gerar: () => Promise<Blob> }
) & {
  titulo?: string;
  nomeDoArquivo: string;
  onFechar: () => void;
  /** dá pra postar no feed do Goating (o cartão é de quem está vendo) */
  noGoating?: PublicacaoNova | undefined;
}) {
  // os dados não mudam com a folha aberta; guardar a primeira versão evita
  // redesenhar o cartão a cada renderização da tela de trás
  const [base] = useState(() => gerar ?? (() => gerarCartao(dados)));
  const [previa, setPrevia] = useState<{ blob: Blob; url: string } | null>(null);
  const [falhou, setFalhou] = useState(false);

  // A imagem é gerada antes do toque em "Compartilhar": o celular só abre a folha de
  // compartilhar logo depois de um toque, e gerar na hora passaria do tempo.
  useEffect(() => {
    let vivo = true;
    let url: string | null = null;
    base()
      .then((blob) => {
        if (!vivo) return;
        url = URL.createObjectURL(blob);
        setPrevia({ blob, url });
      })
      .catch(() => {
        if (vivo) setFalhou(true);
      });
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [base]);

  const goating = useTambemNoGoating(noGoating);

  async function compartilhar() {
    if (!previa) return;
    // a folha do celular tem que abrir logo depois do toque: posta no Goating depois dela
    const resultado = await compartilharImagem(previa.blob, nomeDoArquivo);
    if (resultado === "cancelado") return;
    if (resultado === "baixado") toast.success(tr("Cartão baixado. Manda pra galera!"));
    await goating.publicarMarcados();
    onFechar();
  }

  async function soNoGoating() {
    if (await goating.publicarMarcados()) onFechar();
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={tr("Compartilhar cartão")}
        className="max-h-[94dvh] w-full max-w-[480px] space-y-3 overflow-auto rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <h2 className="text-lg font-extrabold text-foreground">{titulo}</h2>

        <div className="flex justify-center rounded-2xl bg-foreground/[0.06] p-2">
          {previa ? (
            <img
              src={previa.url}
              alt={tr("Prévia do cartão")}
              className="max-h-[62dvh] w-auto rounded-xl shadow-[var(--shadow-float)]"
            />
          ) : falhou ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {tr("Não deu pra gerar o cartão agora.")}
            </p>
          ) : (
            <Skeleton className="h-[56dvh] w-[62%] rounded-xl" />
          )}
        </div>

        {noGoating && <CaixasNoGoating escolha={goating.escolha} onMudar={goating.mudar} />}

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onFechar}>
            {tr("Fechar")}
          </Button>
          <Button className="flex-1" disabled={!previa} onClick={compartilhar}>
            <Share2 className="mr-2 size-4" /> {tr("Compartilhar")}
          </Button>
        </div>
        {goating.marcou && (
          <Button
            variant="ghost"
            className="w-full"
            disabled={goating.publicando}
            onClick={soNoGoating}
          >
            {tr("Só postar no Goating")}
          </Button>
        )}
      </div>
    </div>
  );
}
