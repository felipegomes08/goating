import { noApp } from "@/lib/nativo";
import { localeAtual } from "@/lib/formato";
import { idiomaAtual, tr } from "@/lib/idioma";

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

/**
 * O plugin do Capacitor é um Proxy que responde a qualquer propriedade, inclusive `then`: se ele
 * for devolvido direto de uma função async, o `await` acha que é uma promessa e fica esperando pra
 * sempre. Por isso vai embrulhado num objeto.
 */
async function pluginNativo() {
  const { SpeechRecognition } = await import("@capacitor-community/speech-recognition");
  return { voz: SpeechRecognition };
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
/** Tempo sem texto novo que conta como pausa entre um nome e outro. */
const PAUSA_MS = 1100;

export async function comecarDitado(avisos: Avisos): Promise<Ditado | null> {
  return noApp() ? ditadoNativo(avisos) : ditadoWeb(avisos);
}

async function ditadoNativo({ onTexto, onFim, onErro }: Avisos): Promise<Ditado | null> {
  const { voz } = await pluginNativo();
  try {
    const permissao = await voz.requestPermissions();
    if (permissao.speechRecognition !== "granted") {
      onErro(tr("Libere o microfone pro Goating nas configurações do celular."));
      return null;
    }
  } catch {
    onErro(tr("Não deu pra usar o microfone agora."));
    return null;
  }
  const disponivel = await voz
    .available()
    .then((r) => r.available)
    .catch(() => false);
  if (!disponivel) {
    onErro(
      tr(
        "O reconhecimento de voz do celular está desligado. Ative o Ditado nos ajustes do teclado e tente de novo.",
      ),
    );
    return null;
  }

  // `falas`: o que já fechou em sessões anteriores. `sessao`: o texto da sessão atual (o celular
  // manda ele inteiro de novo a cada pedaço). `cortes`: onde houve pausa, em número de palavras.
  // O Android para sozinho em cada pausa e a gente religa; o iPhone não para, então a pausa é
  // detectada aqui: um tempinho sem texto novo vira corte e o nome fecha.
  const falas: string[] = [];
  let sessao = "";
  let cortes: number[] = [];
  let ativo = true;
  let acabou = false;
  // entre o fim de uma sessão e o começo da outra chega resultado atrasado da anterior: ignora
  let escutando = false;
  let pausa: ReturnType<typeof setTimeout> | undefined;

  const pedacos = () => {
    const palavras = sessao.split(/\s+/).filter(Boolean);
    const limites = [0, ...cortes.filter((c) => c < palavras.length), palavras.length];
    const lista: string[] = [];
    for (let i = 0; i < limites.length - 1; i++) {
      const trecho = palavras.slice(limites[i], limites[i + 1]).join(" ");
      if (trecho) lista.push(trecho);
    }
    return lista;
  };
  const avisar = () => {
    const lista = pedacos();
    const fechados = cortes.length ? cortes[cortes.length - 1]! : 0;
    const total = sessao.split(/\s+/).filter(Boolean).length;
    // o último pedaço só fecha depois da pausa
    const aberto = total > fechados ? (lista.pop() ?? "") : "";
    onTexto([...falas, ...lista], aberto);
  };
  const fechar = () => {
    clearTimeout(pausa);
    falas.push(...pedacos());
    sessao = "";
    cortes = [];
    onTexto([...falas], "");
  };
  const terminar = () => {
    if (acabou) return;
    acabou = true;
    escutando = false;
    fechar();
    void voz.removeAllListeners();
    onFim();
  };
  const ouvir = () => {
    escutando = true;
    return voz
      .start({ language: idiomaDaFala(), maxResults: 1, partialResults: true, popup: false })
      .catch(() => {
        // sem fala por um tempo o Android encerra com erro: só fecha o que já tinha
        if (!ativo) terminar();
      });
  };

  await voz.addListener("partialResults", (d) => {
    if (!escutando) return;
    const texto = d.matches?.[0];
    if (!texto) return;
    sessao = texto;
    avisar();
    clearTimeout(pausa);
    pausa = setTimeout(() => {
      const total = sessao.split(/\s+/).filter(Boolean).length;
      const ultimo = cortes.length ? cortes[cortes.length - 1]! : 0;
      if (total > ultimo) {
        cortes.push(total);
        avisar();
      }
    }, PAUSA_MS);
  });
  await voz.addListener("listeningState", (d) => {
    if (d.status !== "stopped") return;
    escutando = false;
    fechar();
    if (ativo) setTimeout(() => ativo && void ouvir(), 600);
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
    onErro(tr("Esse navegador não reconhece voz."));
    return null;
  }
  // o navegador às vezes encerra sozinho: guarda o que já foi dito e religa
  const anteriores: string[] = [];
  let atuais: string[] = [];
  let ativo = true;
  let rec: ReconhecedorWeb;

  const ligar = () => {
    rec = new Reconhecedor();
    rec.lang = idiomaDaFala();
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
        onErro(tr("Libere o microfone pro Goating no navegador."));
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
      onErro(tr("Não deu pra usar o microfone agora."));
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

/** O reconhecimento pede idioma com região. */
function idiomaDaFala() {
  const locale = localeAtual();
  return locale === "es" ? "es-MX" : locale;
}

const MINUSCULAS = new Set(["da", "de", "do", "das", "dos", "e", "del", "la"]);

/** O que separa um nome do outro na fala, em cada idioma. */
const SEPARADORES = {
  pt: /,|;|\.|\bv[ií]rgula\b|\be\b|\bponto\b|\bpróximo\b/i,
  en: /,|;|\.|\bcomma\b|\band\b|\bnext\b/i,
  es: /,|;|\.|\bcoma\b|\by\b|\bpunto\b|\bsiguiente\b/i,
};

/**
 * Transforma o que foi falado em nomes, um por linha. Separa nas pausas, nas vírgulas e no "e"
 * ("João, Pedrinho e Carlão" → 3 nomes).
 */
export function nomesDoDitado(falas: string[]): string[] {
  return falas
    .flatMap((fala) => fala.split(SEPARADORES[idiomaAtual()]))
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
