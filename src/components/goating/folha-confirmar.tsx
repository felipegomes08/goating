import { Button } from "@/components/ui/button";
import { tr } from "@/lib/idioma";

/**
 * Folha de "tem certeza?" pra ação que não dá pra desfazer com um toque. Fecha tocando fora
 * ou em Cancelar; enquanto a ação roda (`ocupado`), fica aberta e travada.
 */
export function FolhaConfirmar({
  titulo,
  texto,
  acao,
  acaoRodando,
  ocupado = false,
  onConfirmar,
  onFechar,
}: {
  titulo: string;
  texto: string;
  /** rótulo do botão vermelho */
  acao: string;
  /** rótulo enquanto roda ("Tirando…") */
  acaoRodando?: string;
  ocupado?: boolean;
  onConfirmar: () => void;
  onFechar: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55"
      onClick={(e) => {
        if (e.target === e.currentTarget && !ocupado) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-label={titulo}
        className="w-full max-w-[480px] space-y-3 rounded-t-3xl bg-card p-4 pb-[max(var(--sa-bottom),1.5rem)]"
      >
        <h2 className="text-lg font-extrabold text-foreground">{titulo}</h2>
        <p className="text-sm text-muted-foreground">{texto}</p>
        <Button variant="destructive" className="w-full" disabled={ocupado} onClick={onConfirmar}>
          {ocupado ? (acaoRodando ?? acao) : acao}
        </Button>
        <Button variant="outline" className="w-full" disabled={ocupado} onClick={onFechar}>
          {tr("Cancelar")}
        </Button>
      </div>
    </div>
  );
}
