/**
 * Artes da retrospectiva ("Sua temporada"): telas 1080×1920 no jeito dos stories, desenhadas na
 * hora com os números do jogador. Mesmo visual do cartão do MVP e dos destaques da turma.
 */

import { comAlfa, faisca, sorteador } from "@/lib/placar/cartao-perfil";
import { ALTURA, efeitos, iniciais, manchete, nomeCurto, retrato } from "@/lib/placar/cartao-mvp";
import {
  APAGADO,
  BRANCO,
  LARGURA,
  MARGEM,
  MENTA,
  OURO,
  VERDE,
  type Ctx,
  carregarImagem,
  desenharLogo,
  escrever,
  fonte,
  paraArquivo,
  retanguloArredondado,
} from "@/lib/placar/poster";
import { hostDoSite } from "@/lib/site";
import { diaPorExtenso, type Temporada } from "@/lib/retrospectiva/dados";
import { localeAtual, umaCasa } from "@/lib/formato";
import { tr } from "@/lib/idioma";

const UTIL = LARGURA - MARGEM * 2;
const MEIO = LARGURA / 2;
const milhar = (n: number) => n.toLocaleString(localeAtual());
const plural = (n: number, um: string, varios: string) => `${milhar(n)} ${n === 1 ? um : varios}`;

async function prepararCanvas() {
  await Promise.all(
    [600, 800, 900].map((peso) => document.fonts.load(fonte(peso, 40)).catch(() => undefined)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(tr("Esse navegador não desenha imagens."));
  ctx.textBaseline = "alphabetic";
  return { canvas, ctx };
}

/** Fundo escuro com um clarão na cor da tela, faíscas e a palavra vazada gigante atrás. */
function palco(ctx: Ctx, cor: string, marca: string, semente: number) {
  const base = ctx.createLinearGradient(0, 0, 0, ALTURA);
  base.addColorStop(0, "#04130D");
  base.addColorStop(0.5, VERDE);
  base.addColorStop(1, "#03100B");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  const aura = ctx.createRadialGradient(MEIO, 860, 60, MEIO, 860, 820);
  aura.addColorStop(0, comAlfa(cor, 0.42));
  aura.addColorStop(0.55, comAlfa(cor, 0.1));
  aura.addColorStop(1, comAlfa(cor, 0));
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  ctx.save();
  ctx.strokeStyle = comAlfa(cor, 0.06);
  ctx.lineWidth = 22;
  for (let x = -ALTURA; x < LARGURA; x += 150) {
    ctx.beginPath();
    ctx.moveTo(x, ALTURA);
    ctx.lineTo(x + ALTURA * 0.5, 0);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(MEIO, 1560);
  ctx.rotate(-0.055);
  ctx.font = fonte(900, 300);
  const larguraDaMarca = ctx.measureText(marca).width;
  if (larguraDaMarca > LARGURA * 1.1) {
    ctx.font = fonte(900, Math.floor((300 * LARGURA * 1.1) / larguraDaMarca));
  }
  ctx.textAlign = "center";
  ctx.lineWidth = 5;
  ctx.strokeStyle = comAlfa(cor, 0.3);
  ctx.strokeText(marca, 0, 0);
  ctx.restore();

  const sorteio = sorteador(semente);
  for (let i = 0; i < 42; i++) {
    const x = sorteio() * LARGURA;
    const y = 200 + sorteio() * 1450;
    ctx.fillStyle = comAlfa(i % 3 === 0 ? "#FFFFFF" : cor, 0.2 + sorteio() * 0.5);
    faisca(ctx, x, y, 4 + sorteio() * 12);
  }
}

/** Embaixo: o nome do jogador, "Temporada 2026" e o site. */
function rodape(ctx: Ctx, t: Temporada) {
  escrever(ctx, nomeCurto(t.nome), MARGEM, 1806, {
    peso: 800,
    tamanho: 34,
    cor: BRANCO,
    largura: UTIL,
  });
  escrever(ctx, tr("Temporada {{ano}}", { ano: t.ano }), MARGEM, 1852, {
    peso: 600,
    tamanho: 26,
    cor: MENTA,
    largura: UTIL * 0.6,
  });
  escrever(ctx, hostDoSite(), LARGURA - MARGEM, 1852, {
    peso: 600,
    tamanho: 26,
    cor: APAGADO,
    largura: UTIL * 0.38,
    alinhar: "right",
  });
}

type TelaDeNumero = {
  cor: string;
  marca: string;
  /** a frase em cima do número: "EM 2026 VOCÊ MARCOU" */
  chamada: string;
  numero: string;
  /** embaixo do número: "gols" */
  rotulo: string;
  /** até três linhas menores com o contexto */
  detalhes: string[];
};

async function desenharNumero(t: Temporada, tela: TelaDeNumero, semente: number) {
  const { canvas, ctx } = await prepararCanvas();
  palco(ctx, tela.cor, tela.marca, semente);
  await desenharLogo(ctx);

  escrever(ctx, tela.chamada.toUpperCase(), MEIO, 560, {
    peso: 800,
    tamanho: 52,
    cor: MENTA,
    largura: UTIL,
    alinhar: "center",
  });

  ctx.save();
  ctx.shadowColor = comAlfa(tela.cor, 0.9);
  ctx.shadowBlur = 70;
  escrever(ctx, tela.numero, MEIO, 940, {
    peso: 900,
    tamanho: 400,
    cor: BRANCO,
    largura: UTIL,
    alinhar: "center",
    minimo: 120,
  });
  ctx.restore();

  escrever(ctx, tela.rotulo.toUpperCase(), MEIO, 1060, {
    peso: 900,
    tamanho: 76,
    cor: tela.cor,
    largura: UTIL,
    alinhar: "center",
  });

  tela.detalhes.slice(0, 3).forEach((linha, i) => {
    escrever(ctx, linha, MEIO, 1200 + i * 66, {
      peso: 600,
      tamanho: 42,
      cor: comAlfa(BRANCO, 0.85),
      largura: UTIL,
      alinhar: "center",
    });
  });

  rodape(ctx, t);
  return paraArquivo(canvas);
}

async function desenharCapa(t: Temporada, fotoUrl: string | null) {
  const { canvas, ctx } = await prepararCanvas();
  const foto = fotoUrl ? await carregarImagem(fotoUrl) : null;
  retrato(ctx, foto, t.nome, OURO);
  efeitos(ctx, OURO);
  await desenharLogo(ctx);
  manchete(ctx, OURO, tr("SUA TEMPORADA {{ano}}", { ano: t.ano }), String(t.ano));
  escrever(ctx, nomeCurto(t.nome).toUpperCase(), MEIO, 1330, {
    peso: 900,
    tamanho: 96,
    cor: BRANCO,
    largura: UTIL,
    alinhar: "center",
  });
  escrever(ctx, tr("O seu ano no Goating, pelada por pelada"), MEIO, 1420, {
    peso: 600,
    tamanho: 40,
    cor: MENTA,
    largura: UTIL,
    alinhar: "center",
  });
  escrever(ctx, tr("Toque pra passar ›"), MEIO, 1640, {
    peso: 600,
    tamanho: 32,
    cor: APAGADO,
    largura: UTIL,
    alinhar: "center",
  });
  rodape(ctx, t);
  return paraArquivo(canvas);
}

/** A tela final, a mais compartilhada: os quatro números principais num quadro só. */
async function desenharFechamento(t: Temporada, fotoUrl: string | null) {
  const { canvas, ctx } = await prepararCanvas();
  palco(ctx, OURO, String(t.ano), 97);
  await desenharLogo(ctx);

  const foto = fotoUrl ? await carregarImagem(fotoUrl) : null;
  const raio = 130;
  const cy = 400;
  ctx.save();
  ctx.shadowColor = comAlfa(OURO, 0.8);
  ctx.shadowBlur = 40;
  ctx.fillStyle = VERDE;
  ctx.beginPath();
  ctx.arc(MEIO, cy, raio, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (foto) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(MEIO, cy, raio - 8, 0, Math.PI * 2);
    ctx.clip();
    const escala = Math.max((raio * 2) / foto.width, (raio * 2) / foto.height);
    const lw = foto.width * escala;
    const lh = foto.height * escala;
    ctx.drawImage(foto, MEIO - lw / 2, cy - raio - (lh - raio * 2) * 0.2, lw, lh);
    ctx.restore();
  } else {
    escrever(ctx, iniciais(t.nome), MEIO, cy + raio * 0.3, {
      peso: 900,
      tamanho: raio * 0.85,
      cor: comAlfa(BRANCO, 0.9),
      largura: raio * 1.6,
      alinhar: "center",
    });
  }
  ctx.lineWidth = 8;
  ctx.strokeStyle = OURO;
  ctx.beginPath();
  ctx.arc(MEIO, cy, raio - 4, 0, Math.PI * 2);
  ctx.stroke();

  escrever(ctx, nomeCurto(t.nome).toUpperCase(), MEIO, 640, {
    peso: 900,
    tamanho: 72,
    cor: BRANCO,
    largura: UTIL,
    alinhar: "center",
  });
  escrever(ctx, tr("MINHA TEMPORADA {{ano}}", { ano: t.ano }), MEIO, 710, {
    peso: 800,
    tamanho: 40,
    cor: OURO,
    largura: UTIL,
    alinhar: "center",
  });

  const quadros: [string, string][] = [
    [milhar(t.peladas), t.peladas === 1 ? tr("pelada") : tr("peladas")],
    [milhar(t.gols), t.gols === 1 ? tr("gol") : tr("gols")],
    [milhar(t.assistencias), t.assistencias === 1 ? tr("assistência") : tr("assistências")],
    [milhar(t.vitorias), t.vitorias === 1 ? tr("vitória") : tr("vitórias")],
  ];
  const larguraQuadro = (UTIL - 40) / 2;
  const alturaQuadro = 300;
  quadros.forEach(([numero, rotulo], i) => {
    const x = MARGEM + (i % 2) * (larguraQuadro + 40);
    const y = 800 + Math.floor(i / 2) * (alturaQuadro + 40);
    ctx.fillStyle = comAlfa(BRANCO, 0.07);
    retanguloArredondado(ctx, x, y, larguraQuadro, alturaQuadro, 36);
    ctx.fill();
    ctx.strokeStyle = comAlfa(OURO, 0.35);
    ctx.lineWidth = 3;
    ctx.stroke();
    escrever(ctx, numero, x + larguraQuadro / 2, y + 180, {
      peso: 900,
      tamanho: 150,
      cor: BRANCO,
      largura: larguraQuadro - 40,
      alinhar: "center",
      minimo: 60,
    });
    escrever(ctx, rotulo.toUpperCase(), x + larguraQuadro / 2, y + 250, {
      peso: 800,
      tamanho: 36,
      cor: MENTA,
      largura: larguraQuadro - 40,
      alinhar: "center",
    });
  });

  const extras = [
    t.mvps > 0 ? plural(t.mvps, "MVP", "MVPs") : null,
    t.tier ? tr("Tier {{tier}}", { tier: tr(t.tier) }) : null,
    t.turmaDoCoracao ? t.turmaDoCoracao.nome : null,
  ].filter((x): x is string => !!x);
  if (extras.length > 0) {
    escrever(ctx, extras.join("  ·  "), MEIO, 1560, {
      peso: 700,
      tamanho: 40,
      cor: comAlfa(BRANCO, 0.9),
      largura: UTIL,
      alinhar: "center",
    });
  }
  escrever(ctx, tr("E a sua? Veja no app do Goating"), MEIO, 1660, {
    peso: 600,
    tamanho: 34,
    cor: APAGADO,
    largura: UTIL,
    alinhar: "center",
  });
  rodape(ctx, t);
  return paraArquivo(canvas);
}

export type TelaDaRetrospectiva = { nome: string; arquivo: string; gerar: () => Promise<Blob> };

/**
 * As telas da temporada, na ordem do story. Uma tela só entra se tiver o que mostrar
 * (quem não deu assistência não vê a de assistências).
 */
export function telasDaTemporada(t: Temporada, fotoUrl: string | null): TelaDaRetrospectiva[] {
  const arquivo = (parte: string) => `goating-temporada-${t.ano}-${parte}.png`;
  const telas: TelaDaRetrospectiva[] = [
    { nome: tr("Sua temporada"), arquivo: arquivo("capa"), gerar: () => desenharCapa(t, fotoUrl) },
  ];
  const numero = (parte: string, nome: string, tela: TelaDeNumero, semente: number) =>
    telas.push({ nome, arquivo: arquivo(parte), gerar: () => desenharNumero(t, tela, semente) });

  numero(
    "peladas",
    tr("Peladas"),
    {
      cor: MENTA,
      marca: tr("JOGOU"),
      chamada: tr("Em {{ano}} você entrou em campo", { ano: t.ano }),
      numero: milhar(t.peladas),
      rotulo: t.peladas === 1 ? tr("pelada") : tr("peladas"),
      detalhes: [
        plural(t.jogos, tr("jogo"), tr("jogos")),
        t.turmas > 1 ? tr("em {{turmas}} turmas diferentes", { turmas: milhar(t.turmas) }) : "",
      ].filter(Boolean),
    },
    11,
  );

  if (t.gols > 0) {
    numero(
      "gols",
      tr("Gols"),
      {
        cor: "#FF8A4C",
        marca: tr("GOLS"),
        chamada: tr("E balançou a rede"),
        numero: milhar(t.gols),
        rotulo: t.gols === 1 ? tr("gol") : tr("gols"),
        detalhes: [
          t.melhorDiaDeGols && t.melhorDiaDeGols.total > 1
            ? tr("{{total}} gols em {{data}}", {
                total: t.melhorDiaDeGols.total,
                data: diaPorExtenso(t.melhorDiaDeGols.data),
              })
            : "",
          t.hatTricks > 0 ? `${plural(t.hatTricks, "hat-trick", "hat-tricks")} 🎩` : "",
          t.peladas > 0
            ? tr("média de {{gols}} por pelada", { gols: umaCasa(t.gols / t.peladas) })
            : "",
        ].filter(Boolean),
      },
      23,
    );
  }

  if (t.assistencias > 0) {
    numero(
      "assistencias",
      tr("Assistências"),
      {
        cor: "#7FE0A0",
        marca: tr("PASSE"),
        chamada: tr("Garçom de mão cheia"),
        numero: milhar(t.assistencias),
        rotulo: t.assistencias === 1 ? tr("assistência") : tr("assistências"),
        detalhes: [
          t.melhorDiaDeAssistencias && t.melhorDiaDeAssistencias.total > 1
            ? tr("{{total}} num dia só ({{data}})", {
                total: t.melhorDiaDeAssistencias.total,
                data: diaPorExtenso(t.melhorDiaDeAssistencias.data),
              })
            : "",
        ].filter(Boolean),
      },
      31,
    );
  }

  if (t.defesas > 0) {
    numero(
      "defesas",
      tr("Defesas"),
      {
        cor: "#4FC3F7",
        marca: tr("PAREDE"),
        chamada: tr("Debaixo das traves"),
        numero: milhar(t.defesas),
        rotulo: t.defesas === 1 ? tr("defesa épica") : tr("defesas épicas"),
        detalhes: [tr("muito gol que não saiu foi culpa sua")],
      },
      37,
    );
  }

  if (t.jogos > 0) {
    numero(
      "vitorias",
      tr("Vitórias"),
      {
        cor: OURO,
        marca: tr("VENCEU"),
        chamada: tr("Resultado em campo"),
        numero: `${t.aproveitamento}%`,
        rotulo: tr("de aproveitamento"),
        detalhes: [
          `${plural(t.vitorias, tr("vitória"), tr("vitórias"))} · ${plural(t.empates, tr("empate"), tr("empates"))} · ${plural(t.derrotas, tr("derrota"), tr("derrotas"))}`,
        ],
      },
      43,
    );
  }

  if (t.mvps > 0) {
    numero(
      "mvps",
      "MVPs",
      {
        cor: "#F7D774",
        marca: "MVP",
        chamada: tr("A galera votou em você"),
        numero: milhar(t.mvps),
        rotulo: t.mvps === 1 ? tr("vez MVP") : tr("vezes MVP"),
        detalhes: [tr("o melhor da pelada, escolhido por quem jogou")],
      },
      53,
    );
  }

  if (t.turmaDoCoracao) {
    const turma = t.turmaDoCoracao;
    numero(
      "turma",
      tr("Turma do coração"),
      {
        cor: "#9C8CFF",
        marca: tr("TURMA"),
        chamada: tr("Sua turma do coração"),
        numero: milhar(turma.peladas),
        rotulo: turma.peladas === 1 ? tr("pelada juntos") : tr("peladas juntos"),
        detalhes: [
          turma.nome,
          turma.diaDaSemana
            ? tr("quase sempre na {{diaDaSemana}}", { diaDaSemana: tr(turma.diaDaSemana) })
            : "",
        ].filter(Boolean),
      },
      61,
    );
  }

  if (t.conquistas + t.destaques > 0) {
    numero(
      "conquistas",
      tr("Conquistas"),
      {
        cor: "#F2CF6B",
        marca: tr("TROFÉU"),
        chamada: tr("Pra prateleira"),
        numero: milhar(t.conquistas + t.destaques),
        rotulo: t.conquistas + t.destaques === 1 ? "conquista" : "conquistas",
        detalhes: [
          t.conquistas > 0
            ? plural(t.conquistas, tr("medalha no perfil"), tr("medalhas no perfil"))
            : "",
          t.destaques > 0
            ? plural(t.destaques, tr("destaque da turma"), tr("destaques da turma"))
            : "",
          t.tier ? tr("e terminou o ano no tier {{tier}}", { tier: tr(t.tier) }) : "",
        ].filter(Boolean),
      },
      71,
    );
  }

  telas.push({
    nome: tr("Resumo da temporada"),
    arquivo: arquivo("resumo"),
    gerar: () => desenharFechamento(t, fotoUrl),
  });
  return telas;
}
