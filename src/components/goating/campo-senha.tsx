import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/idioma";

/** Campo de senha com o olhinho pra mostrar ou esconder o que está sendo digitado. */
export function CampoSenha({ className, ...props }: Omit<ComponentProps<typeof Input>, "type">) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className={cn("relative", className)}>
      <Input {...props} type={visivel ? "text" : "password"} className="pr-11" />
      <button
        type="button"
        aria-label={visivel ? tr("Esconder senha") : tr("Mostrar senha")}
        aria-pressed={visivel}
        onClick={() => setVisivel((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground"
      >
        {visivel ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
