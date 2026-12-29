// Manda avisos pros celulares: Android pelo Firebase (FCM), iPhone direto pela Apple (APNs).
// É chamada pelo banco de dois jeitos:
//   { id }          uma notificação nova do sino, pro celular de quem recebeu;
//   { mensagem_id } uma mensagem nova no chat da turma, pros celulares dos outros membros.
//
// Não precisa de login: a função lê com a chave de serviço e só envia se o aviso acabou de ser
// criado e ainda não foi enviado (quem chamar de novo com o mesmo id não consegue reenviar).
//
// Segredos (painel do Supabase > Edge Functions > Secrets):
//   FCM_SERVICE_ACCOUNT = o JSON da conta de serviço do Firebase;
//   APNS_KEY            = o conteúdo do arquivo AuthKey_XXXX.p8 da Apple (chave "Goating APNs");
//   APNS_KEY_ID         = o Key ID dessa chave (os 10 caracteres do nome do arquivo).
import { createClient } from "jsr:@supabase/supabase-js@2";

/** Cada tipo de aviso pertence a um grupo que a pessoa pode desligar no perfil. */
const GRUPO: Record<string, string> = {
  nova_pelada: "peladas",
  lembrete: "peladas",
  mudou: "peladas",
  cancelada: "peladas",
  tirado: "peladas",
  pedido_aceito: "peladas",
  confirmou: "organizador",
  pedido_pelada: "organizador",
  lotou: "organizador",
  desistiu: "organizador",
  lembrete_org: "organizador",
  entrou_turma: "turma",
  pedido_turma: "turma",
  pedido_aceito_turma: "turma",
  admin: "turma",
  denuncia_chat: "turma",
  pendente: "organizador",
  liga: "turma",
  destaque: "turma",
  turma_parada: "turma",
  avaliar: "avaliacao",
  avaliar_fim: "avaliacao",
  mvp: "avaliacao",
  mvp_voce: "avaliacao",
  quem_avaliou: "avaliacao",
  subiu: "conquistas",
  colega_subiu: "conquistas",
  conquista: "conquistas",
  seguidor: "social",
  comentario: "social",
  reacao: "social",
};

type ContaDeServico = { client_email: string; private_key: string; project_id: string };

/** Equipe da conta de desenvolvedor da Apple e o app (o "topic" do APNs). */
const APPLE_TEAM_ID = "JNWJTQ4898";
const APP_IOS = "br.com.goating.app";

const base64url = (dados: ArrayBuffer | string) =>
  btoa(typeof dados === "string" ? dados : String.fromCharCode(...new Uint8Array(dados)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** Token de acesso do Google pra API do Firebase, assinado com a chave da conta de serviço. */
async function tokenDoGoogle(conta: ContaDeServico) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = base64url(
    JSON.stringify({
      iss: conta.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: agora,
      exp: agora + 3600,
    }),
  );
  const pem = conta.private_key.replace(
    /-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,
    "",
  );
  const chave = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinatura = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    chave,
    new TextEncoder().encode(`${cabecalho}.${corpo}`),
  );
  const resposta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${cabecalho}.${corpo}.${base64url(assinatura)}`,
    }),
  });
  if (!resposta.ok) throw new Error(`token do Google: ${resposta.status}`);
  return ((await resposta.json()) as { access_token: string }).access_token;
}

/** Token do APNs (assinado com a chave .p8): vale até 1 hora, a Apple recusa se for gerado toda hora. */
let tokenDaApple: { valor: string; criado: number } | null = null;

async function tokenDoApns() {
  const agora = Math.floor(Date.now() / 1000);
  if (tokenDaApple && agora - tokenDaApple.criado < 40 * 60) return tokenDaApple.valor;
  const chavePem = Deno.env.get("APNS_KEY");
  const keyId = Deno.env.get("APNS_KEY_ID");
  if (!chavePem || !keyId) throw new Error("faltam os segredos APNS_KEY e APNS_KEY_ID");
  const cabecalho = base64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const corpo = base64url(JSON.stringify({ iss: APPLE_TEAM_ID, iat: agora }));
  const pem = chavePem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const chave = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const assinatura = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    chave,
    new TextEncoder().encode(`${cabecalho}.${corpo}`),
  );
  tokenDaApple = { valor: `${cabecalho}.${corpo}.${base64url(assinatura)}`, criado: agora };
  return tokenDaApple.valor;
}

type Aviso = {
  titulo: string;
  corpo: string;
  link: string;
  /** mesma etiqueta = o aviso novo substitui o anterior na bandeja (um por chat de turma) */
  etiqueta?: string;
  /** chat de turma do aviso: com o app aberto nesse chat, o aviso não aparece */
  chat?: string;
};

type Banco = ReturnType<typeof createClient>;

type Celular = { token: string; plataforma: string | null };

/** Envia o mesmo aviso pra uma lista de celulares (Android e iPhone). */
async function enviarParaCelulares(banco: Banco, celulares: Celular[], aviso: Aviso) {
  const iphones = celulares.filter((c) => c.plataforma === "ios").map((c) => c.token);
  const androids = celulares.filter((c) => c.plataforma !== "ios").map((c) => c.token);
  await Promise.all([
    enviarPeloFirebase(banco, androids, aviso),
    enviarPelaApple(banco, iphones, aviso),
  ]);
}

/** iPhones: direto pela Apple, e tira da lista os que não existem mais. */
async function enviarPelaApple(banco: Banco, tokens: string[], aviso: Aviso) {
  if (tokens.length === 0) return;
  const jwt = await tokenDoApns();
  await Promise.all(
    tokens.map(async (token) => {
      const resposta = await fetch(`https://api.push.apple.com/3/device/${token}`, {
        method: "POST",
        headers: {
          authorization: `bearer ${jwt}`,
          "apns-topic": APP_IOS,
          "apns-push-type": "alert",
          "apns-priority": "10",
          ...(aviso.etiqueta ? { "apns-collapse-id": aviso.etiqueta } : {}),
        },
        body: JSON.stringify({
          aps: {
            alert: { title: aviso.titulo, body: aviso.corpo },
            sound: "default",
            ...(aviso.etiqueta ? { "thread-id": aviso.etiqueta } : {}),
          },
          link: aviso.link,
          ...(aviso.chat ? { chat: aviso.chat } : {}),
        }),
      });
      // celular que desinstalou o app ou token inválido: sai da lista (outros erros não apagam)
      if (resposta.status === 410 || resposta.status === 400) {
        const erro = await resposta.text();
        if (/Unregistered|BadDeviceToken/.test(erro)) {
          await banco.from("dispositivos").delete().eq("token", token);
        }
      } else {
        await resposta.body?.cancel();
      }
    }),
  );
}

/** Androids: pelo Firebase, e tira da lista os que não existem mais. */
async function enviarPeloFirebase(banco: Banco, tokens: string[], aviso: Aviso) {
  if (tokens.length === 0) return;
  const segredo = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!segredo) throw new Error("falta o segredo FCM_SERVICE_ACCOUNT");
  const conta = JSON.parse(segredo) as ContaDeServico;
  const acesso = await tokenDoGoogle(conta);

  await Promise.all(
    tokens.map(async (token) => {
      const resposta = await fetch(
        `https://fcm.googleapis.com/v1/projects/${conta.project_id}/messages:send`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${acesso}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: aviso.titulo, body: aviso.corpo },
              data: { link: aviso.link, ...(aviso.chat ? { chat: aviso.chat } : {}) },
              android: {
                priority: "high",
                notification: {
                  channel_id: "goating",
                  icon: "ic_stat_goating",
                  color: "#5EF28E",
                  ...(aviso.etiqueta ? { tag: aviso.etiqueta } : {}),
                },
              },
            },
          }),
        },
      );
      // celular que desinstalou o app ou trocou de token: sai da lista (outros erros não apagam)
      if (resposta.status === 404 || resposta.status === 400) {
        const erro = await resposta.text();
        if (/UNREGISTERED|registration token is not a valid/i.test(erro)) {
          await banco.from("dispositivos").delete().eq("token", token);
        }
      }
    }),
  );
}

type Idioma = "pt" | "en" | "es";

/** Textos dos avisos do chat, no idioma de quem recebe. Os do sino já chegam traduzidos do banco. */
const TEXTOS: Record<
  Idioma,
  {
    alguem: string;
    pelada: string;
    ligaFim: (liga: string, campeao: string | null) => string;
    rodada: (liga: string, rodada: number, lider: string | null, pontos: number) => string;
    lista: (pelada: string) => string;
    cobranca: (pelada: string) => string;
  }
> = {
  pt: {
    alguem: "Alguém",
    pelada: "pelada",
    ligaFim: (liga, campeao) => `🏆 ${liga} acabou${campeao ? `: ${campeao} campeão` : ""}!`,
    rodada: (liga, rodada, lider, pontos) =>
      `🏆 ${liga} · Rodada ${rodada}${lider ? `: ${lider} lidera com ${pontos} pontos` : ""}`,
    lista: (pelada) => `📋 Lista: ${pelada}. Toque pra dizer se vai.`,
    cobranca: (pelada) => `💰 Cobrança: ${pelada}. Veja quem já pagou.`,
  },
  en: {
    alguem: "Someone",
    pelada: "game",
    ligaFim: (liga, campeao) => `🏆 ${liga} is over${campeao ? `. Champion: ${campeao}` : ""}!`,
    rodada: (liga, rodada, lider, pontos) =>
      `🏆 ${liga} · Round ${rodada}${lider ? `: ${lider} leads with ${pontos} points` : ""}`,
    lista: (pelada) => `📋 List: ${pelada}. Tap to say if you're in.`,
    cobranca: (pelada) => `💰 Payment: ${pelada}. See who already paid.`,
  },
  es: {
    alguem: "Alguien",
    pelada: "partido",
    ligaFim: (liga, campeao) => `🏆 ¡${liga} terminó${campeao ? `! Campeón: ${campeao}` : "!"}`,
    rodada: (liga, rodada, lider, pontos) =>
      `🏆 ${liga} · Fecha ${rodada}${lider ? `: ${lider} lidera con ${pontos} puntos` : ""}`,
    lista: (pelada) => `📋 Lista: ${pelada}. Toca para decir si vas.`,
    cobranca: (pelada) => `💰 Cobro: ${pelada}. Mira quién ya pagó.`,
  },
};

const limitar = (texto: string, max: number) =>
  texto.length > max ? `${texto.slice(0, max - 1).trimEnd()}…` : texto;

/** Aviso de uma mensagem do chat da turma, pros outros membros (menos quem silenciou). */
async function avisoDoChat(banco: Banco, mensagemId: string) {
  // marca como enviada antes de enviar: chamar de novo com o mesmo id não reenvia
  const { data: msg } = await banco
    .from("mensagens_da_turma")
    .update({ push_enviado_em: new Date().toISOString() })
    .eq("id", mensagemId)
    .is("push_enviado_em", null)
    .is("apagada_em", null)
    .gt("criado_em", new Date(Date.now() - 5 * 60_000).toISOString())
    .select("crew_id, autor_id, tipo, texto, match_id, dados")
    .maybeSingle();
  if (!msg) return "nada a enviar";

  const [turmaRes, membrosRes, silenciadosRes, autorRes, peladaRes] = await Promise.all([
    banco.from("crews").select("nome, dono_id, excluida_em").eq("id", msg.crew_id).maybeSingle(),
    banco
      .from("crew_members")
      .select("user_id")
      .eq("crew_id", msg.crew_id)
      .is("removido_em", null)
      .not("user_id", "is", null),
    banco
      .from("chat_da_turma_leitura")
      .select("user_id")
      .eq("crew_id", msg.crew_id)
      .eq("silenciado", true),
    msg.autor_id
      ? banco.from("profiles").select("nome_exibicao").eq("id", msg.autor_id).maybeSingle()
      : Promise.resolve({ data: null }),
    msg.match_id
      ? banco.from("matches").select("titulo").eq("id", msg.match_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const turma = turmaRes.data;
  if (!turma || turma.excluida_em) return "turma não existe";

  const silenciados = new Set((silenciadosRes.data ?? []).map((s) => s.user_id as string));
  const destino = new Set(
    [...(membrosRes.data ?? []).map((m) => m.user_id as string), turma.dono_id as string].filter(
      (u) => !!u && u !== msg.autor_id && !silenciados.has(u),
    ),
  );
  if (destino.size === 0) return "ninguém pra avisar";

  // quem bloqueou o autor não recebe aviso das mensagens dele
  if (msg.autor_id) {
    const { data: bloquearam } = await banco
      .from("bloqueios")
      .select("user_id")
      .eq("bloqueado_id", msg.autor_id)
      .in("user_id", [...destino]);
    for (const b of bloquearam ?? []) destino.delete(b.user_id as string);
    if (destino.size === 0) return "ninguém pra avisar";
  }

  // quem desligou "Chat das turmas" nos avisos do celular fica de fora
  const { data: perfis } = await banco
    .from("profiles")
    .select("id, push_desligados, idioma")
    .in("id", [...destino]);
  const idiomaDe = new Map<string, Idioma>();
  for (const p of perfis ?? []) {
    if (((p.push_desligados as string[] | null) ?? []).includes("chat")) destino.delete(p.id);
    idiomaDe.set(p.id as string, p.idioma as Idioma);
  }
  if (destino.size === 0) return "todos desligados";

  const { data: celulares } = await banco
    .from("dispositivos")
    .select("token, plataforma, user_id")
    .in("user_id", [...destino]);
  if (!celulares?.length) return "sem celular";

  const autor = (autorRes.data?.nome_exibicao as string | undefined)?.split(" ")[0];
  const pelada = peladaRes.data?.titulo as string | undefined;
  const liga = (msg.dados ?? {}) as {
    evento?: string;
    liga?: string;
    rodada?: number;
    lider?: string | null;
    pontos?: number;
  };
  const corpoEm = (t: (typeof TEXTOS)[Idioma]) => {
    if (msg.tipo === "liga") {
      return liga.evento === "fim"
        ? t.ligaFim(liga.liga ?? "", liga.lider ?? null)
        : t.rodada(
            liga.liga ?? "",
            liga.rodada ?? 0,
            liga.lider?.split(" ")[0] ?? null,
            liga.pontos ?? 0,
          );
    }
    if (msg.tipo === "lista") return t.lista(pelada ?? t.pelada);
    if (msg.tipo === "pagamento") return t.cobranca(pelada ?? t.pelada);
    return `${autor ?? t.alguem}: ${limitar((msg.texto as string | null) ?? "", 180)}`;
  };

  // um envio por idioma, com os celulares de quem usa o app nele
  await Promise.all(
    (Object.keys(TEXTOS) as Idioma[]).map((idioma) =>
      enviarParaCelulares(
        banco,
        (celulares as (Celular & { user_id: string })[]).filter(
          (c) => (idiomaDe.get(c.user_id) ?? "pt") === idioma,
        ),
        {
          titulo: turma.nome as string,
          corpo: corpoEm(TEXTOS[idioma]),
          link: `/turma/${msg.crew_id}/chat`,
          etiqueta: `chat-${msg.crew_id}`,
          chat: msg.crew_id as string,
        },
      ),
    ),
  );
  return "ok";
}

/** Aviso de uma notificação do sino, pro celular de quem recebeu. */
async function avisoDoSino(banco: Banco, id: string) {
  // marca como enviada antes de enviar: chamar de novo com o mesmo id não reenvia
  const { data: aviso } = await banco
    .from("notificacoes")
    .update({ push_enviado_em: new Date().toISOString() })
    .eq("id", id)
    .is("push_enviado_em", null)
    .gt("criado_em", new Date(Date.now() - 5 * 60_000).toISOString())
    .select("user_id, tipo, titulo, corpo, link")
    .maybeSingle();
  if (!aviso) return "nada a enviar";

  const { data: perfil } = await banco
    .from("profiles")
    .select("push_desligados")
    .eq("id", aviso.user_id)
    .maybeSingle();
  const grupo = GRUPO[aviso.tipo as string] ?? "outros";
  if (((perfil?.push_desligados as string[] | null) ?? []).includes(grupo)) return "desligado";

  const { data: celulares } = await banco
    .from("dispositivos")
    .select("token, plataforma")
    .eq("user_id", aviso.user_id);
  if (!celulares?.length) return "sem celular";

  await enviarParaCelulares(banco, celulares as Celular[], {
    titulo: aviso.titulo as string,
    corpo: (aviso.corpo as string | null) ?? "",
    link: (aviso.link as string | null) ?? "/notificacoes",
  });
  return "ok";
}

Deno.serve(async (req) => {
  const { id, mensagem_id } = (await req.json().catch(() => ({}))) as {
    id?: string;
    mensagem_id?: string;
  };
  if (!id && !mensagem_id) return new Response("sem id", { status: 400 });

  const banco = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  try {
    return new Response(
      mensagem_id ? await avisoDoChat(banco, mensagem_id) : await avisoDoSino(banco, id!),
    );
  } catch (e) {
    return new Response(e instanceof Error ? e.message : String(e), { status: 500 });
  }
});
