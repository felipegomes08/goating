import { noApp } from "@/lib/nativo";

/**
 * Ditado de nomes: a pessoa fala e vira texto. No app usa o reconhecimento de voz do celular
 * (plugin nativo); no navegador, a API de voz do Chrome/Safari. Nada é gravado: só o texto.
 */

type ResultadoWeb = { isFinal: boolean; 0: { transcript: string } };
type EventoWeb = { results: ArrayLike<ResultadoWeb> };
type ReconhecedorWeb = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: EventoWeb) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function reconhecedorWeb(): (new () => ReconhecedorWeb) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (
    ((w["SpeechRecognition"] ?? w["webkitSpeechRecognition"]) as
      (new () => ReconhecedorWeb) | undefined) ?? null
  );
}

async function pluginNativo() {
  const { SpeechRecognition } = await import("@capacitor-community/speech-recognition");
  return SpeechRecognition;
}

export async function ditadoDisponivel() {
  // no app o plugin vem junto sempre: o botão aparece e, se o celular não deixar, avisa ao tocar
  // (no iPhone o "available" dava falso antes de pedir a permissão e o botão sumia)
  if (noApp()) return true;
  return reconhecedorWeb() !== null;
}

export type Ditado = { parar: () => void };

type Avisos = {
  /** `falas`: o que já foi dito e fechado (uma por pausa); `parcial`: o que está sendo dito */
  onTexto: (falas: string[], parcial: string) => void;
  onFim: () => void;
  onErro: (mensagem: string) => void;
};

/** Para sozinho depois desse tempo, pra não ficar com o microfone aberto esquecido. */
const LIMITE_MS = 3 * 60_000;

export async function comecarDitado(avisos: Avisos): Promise<Ditado | null> {
  return noApp() ? ditadoNativo(avisos) : ditadoWeb(avisos);
}

async function ditadoNativo({ onTexto, onFim, onErro }: Avisos): Promise<Ditado | null> {
  const voz = await pluginNativo();
  try {
    const permissao = await voz.requestPermissions();
    if (permissao.speechRecognition !== "granted") {
      onErro("Libere o microfone pro Goating nas configurações do celular.");
      return null;
    }
  } catch {
    onErro("Não deu pra usar o microfone agora.");
    return null;
  }
  const disponivel = await voz
    .available()
    .then((r) => r.available)
    .catch(() => false);
  if (!disponivel) {
    onErro(
      "O reconhecimento de voz do celular está desligado. Ative o Ditado nos ajustes do teclado e tente de novo.",
    );
    return null;
  }

  const falas: string[] = [];
  let parcial = "";
  let ativo = true;
  let acabou = false;

  const fechar = () => {
    if (parcial.trim()) falas.push(parcial.trim());
    parcial = "";
    onTexto([...falas], "");
  };
  const terminar = () => {
    if (acabou) return;
    acabou = true;
    fechar();
    void voz.removeAllListeners();
    onFim();
  };
  const ouvir = () =>
    voz
      .start({ language: "pt-BR", maxResults: 1, partialResults: true, popup: false })
      .catch(() => {
        // sem fala por um tempo o Android encerra com erro: só fecha o que já tinha
        if (!ativo) terminar();
      });

  await voz.addListener("partialResults", (d) => {
    parcial = d.matches?.[0] ?? parcial;
    onTexto([...falas], parcial);
  });
  await voz.addListener("listeningState", (d) => {
    if (d.status !== "stopped") return;
    // cada pausa fecha uma fala; no Android o reconhecimento para na pausa e a gente religa
    fechar();
    if (ativo) setTimeout(() => ativo && void ouvir(), 200);
    else terminar();
  });

  const limite = setTimeout(() => parar(), LIMITE_MS);
  function parar() {
    clearTimeout(limite);
    ativo = false;
    void voz
      .stop()
      .catch(() => undefined)
      .finally(() => setTimeout(terminar, 400));
  }
  void ouvir();
  return { parar };
}

function ditadoWeb({ onTexto, onFim, onErro }: Avisos): Ditado | null {
  const Reconhecedor = reconhecedorWeb();
  if (!Reconhecedor) {
    onErro("Esse navegador não reconhece voz.");
    return null;
  }
  // o navegador às vezes encerra sozinho: guarda o que já foi dito e religa
  const anteriores: string[] = [];
  let atuais: string[] = [];
  let ativo = true;
  let rec: ReconhecedorWeb;

  const ligar = () => {
    rec = new Reconhecedor();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      const fechadas: string[] = [];
      let parcial = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) fechadas.push(r[0].transcript.trim());
        else parcial += r[0].transcript;
      }
      atuais = fechadas.filter(Boolean);
      onTexto([...anteriores, ...atuais], parcial.trim());
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        ativo = false;
        onErro("Libere o microfone pro Goating no navegador.");
      }
    };
    rec.onend = () => {
      anteriores.push(...atuais);
      atuais = [];
      if (ativo) ligar();
      else {
        onTexto([...anteriores], "");
        onFim();
      }
    };
    try {
      rec.start();
    } catch {
      ativo = false;
      onErro("Não deu pra usar o microfone agora.");
    }
  };

  const limite = setTimeout(() => parar(), LIMITE_MS);
  function parar() {
    clearTimeout(limite);
    ativo = false;
    rec.stop();
  }
  ligar();
  return { parar };
}

const MINUSCULAS = new Set(["da", "de", "do", "das", "dos", "e"]);

/**
 * Transforma o que foi falado em nomes, um por linha. Separa nas pausas, nas vírgulas e no "e"
 * ("João, Pedrinho e Carlão" → 3 nomes).
 */
export function nomesDoDitado(falas: string[]): string[] {
  return falas
    .flatMap((fala) => fala.split(/,|;|\.|\bv[ií]rgula\b|\be\b|\bponto\b|\bpróximo\b/i))
    .map((n) => n.replace(/\s+/g, " ").trim())
    .filter((n) => n.length > 1)
    .map((n) =>
      n
        .split(" ")
        .map((p, i) =>
          i > 0 && MINUSCULAS.has(p.toLowerCase())
            ? p.toLowerCase()
            : p.charAt(0).toUpperCase() + p.slice(1),
        )
        .join(" "),
    );
}
