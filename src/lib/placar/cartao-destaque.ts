/**
 * Artes dos destaques da turma (os "stories"): uma por categoria (craque, artilheiro, goleiro...)
 * no fim da liga, do mês e do ano, e a capa com todos os vencedores. 1080×1920, no visual do
 * cartão do MVP: foto do jogador no topo, faixa inclinada com a manchete, nome e o número.
 */

import { comAlfa, faisca, sorteador } from "@/lib/placar/cartao-perfil";
import { ALTURA, efeitos, iniciais, manchete, nomeCurto, retrato } from "@/lib/placar/cartao-mvp";
import {
  APAGADO,
  BRANCO,
  LARGURA,
  MARGEM,
  MENTA,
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
import { tr } from "@/lib/idioma";
import { detalheDoDestaque, periodoDoDestaque } from "@/lib/placar/destaque-texto";
import { juntarNomes } from "@/lib/formato";

export type CategoriaDeDestaque =
  "craque" | "artilheiro" | "goleiro" | "garcom" | "paredao" | "rei_mvp" | "mais_presente";
export type TipoDeDestaque = "liga" | "mes" | "ano";

/** Ordem em que as artes aparecem no story, com o nome, a palavra de fundo e a cor de cada uma. */
export const CATEGORIAS_DE_DESTAQUE: {
  id: CategoriaDeDestaque;
  nome: string;
  marca: string;
  cor: string;
  emoji: string;
}[] = [
  { id: "craque", nome: "Craque", marca: "CRAQUE", cor: "#E9BC4B", emoji: "👑" },
  { id: "artilheiro", nome: "Artilheiro", marca: "GOLS", cor: "#FF8A4C", emoji: "⚽" },
  { id: "goleiro", nome: "Goleiro menos vazado", marca: "PAREDE", cor: "#4FC3F7", emoji: "🧤" },
  { id: "garcom", nome: "Garçom", marca: "PASSE", cor: "#7FE0A0", emoji: "🎯" },
  { id: "paredao", nome: "Paredão", marca: "DEFESA", cor: "#9C8CFF", emoji: "🧱" },
  { id: "rei_mvp", nome: "Rei do MVP", marca: "MVP", cor: "#F7D774", emoji: "⭐" },
  { id: "mais_presente", nome: "Mais presente", marca: "PRESENTE", cor: "#7FE0A0", emoji: "📅" },
];

export const categoriaDeDestaque = (id: string) =>
  CATEGORIAS_DE_DESTAQUE.find((c) => c.id === id) ?? CATEGORIAS_DE_DESTAQUE[0]!;

export type VencedorDoDestaque = { nome: string; fotoUrl: string | null };

export type DadosDoDestaque = {
  categoria: CategoriaDeDestaque;
  tipo: TipoDeDestaque;
  /** 'Liga de Fim de Ano', 'outubro de 2026', '2026' */
  titulo: string;
  turma: string;
  /** um ou mais (empate) */
  vencedores: VencedorDoDestaque[];
  /** '12 gols', 'média 6,2 · 4 jogos' */
  detalhe: string;
};

export type DadosDaCapa = {
  tipo: TipoDeDestaque;
  titulo: string;
  turma: string;
  linhas: { categoria: CategoriaDeDestaque; nomes: string[]; detalhe: string }[];
};

/** "DO MÊS" / "DE 2026" / "DA LIGA" pra manchete; o período escrito vai no canto. */
function sufixo(tipo: TipoDeDestaque, titulo: string) {
  if (tipo === "liga") return tr("DA LIGA");
  if (tipo === "ano") return tr("DE {{titulo}}", { titulo });
  return tr("DO MÊS");
}

const periodoNoCanto = (tipo: TipoDeDestaque, titulo: string) =>
  periodoDoDestaque(tipo, titulo).toUpperCase();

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

/** Rodapé: turma em menta à esquerda, o site à direita. */
function rodape(ctx: Ctx, turma: string, titulo: string) {
  const util = LARGURA - MARGEM * 2;
  escrever(ctx, turma, MARGEM, 1806, { peso: 800, tamanho: 34, cor: BRANCO, largura: util });
  escrever(ctx, titulo, MARGEM, 1852, {
    peso: 600,
    tamanho: 26,
    cor: MENTA,
    largura: util * 0.6,
  });
  escrever(ctx, hostDoSite(), LARGURA - MARGEM, 1852, {
    peso: 600,
    tamanho: 26,
    cor: APAGADO,
    largura: util * 0.38,
    alinhar: "right",
  });
}

/** Foto redonda (ou iniciais) com anel na cor da categoria, pra quando é empate. */
function fotoRedonda(
  ctx: Ctx,
  foto: ImageBitmap | null,
  nome: string,
  x: number,
  y: number,
  raio: number,
  cor: string,
) {
  ctx.save();
  ctx.shadowColor = comAlfa(cor, 0.8);
  ctx.shadowBlur = 40;
  ctx.fillStyle = VERDE;
  ctx.beginPath();
  ctx.arc(x, y, raio, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, raio - 8, 0, Math.PI * 2);
  ctx.clip();
  if (foto) {
    const escala = Math.max((raio * 2) / foto.width, (raio * 2) / foto.height);
    const lw = foto.width * escala;
    const lh = foto.height * escala;
    ctx.drawImage(foto, x - lw / 2, y - raio - (lh - raio * 2) * 0.2, lw, lh);
  } else {
    escrever(ctx, iniciais(nome), x, y + raio * 0.3, {
      peso: 900,
      tamanho: raio * 0.85,
      cor: comAlfa(BRANCO, 0.9),
      largura: raio * 1.6,
      alinhar: "center",
    });
  }
  ctx.restore();
  ctx.lineWidth = 8;
  ctx.strokeStyle = cor;
  ctx.beginPath();
  ctx.arc(x, y, raio - 4, 0, Math.PI * 2);
  ctx.stroke();
}

/** Fundo escuro com um clarão na cor da categoria (empate e capa, que não têm foto grande). */
function palco(ctx: Ctx, cor: string) {
  const base = ctx.createLinearGradient(0, 0, 0, ALTURA);
  base.addColorStop(0, "#04130D");
  base.addColorStop(0.5, VERDE);
  base.addColorStop(1, "#03100B");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  const aura = ctx.createRadialGradient(LARGURA / 2, 600, 60, LARGURA / 2, 600, 760);
  aura.addColorStop(0, comAlfa(cor, 0.45));
  aura.addColorStop(0.55, comAlfa(cor, 0.1));
  aura.addColorStop(1, comAlfa(cor, 0));
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  const sorteio = sorteador(41);
  for (let i = 0; i < 46; i++) {
    const x = sorteio() * LARGURA;
    const y = 180 + sorteio() * 1400;
    ctx.fillStyle = comAlfa(i % 3 === 0 ? "#FFFFFF" : cor, 0.25 + sorteio() * 0.5);
    faisca(ctx, x, y, 4 + sorteio() * 12);
  }
}

export async function desenharDestaque(dados: DadosDoDestaque): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = await prepararCanvas();
  const cat = categoriaDeDestaque(dados.categoria);
  const util = LARGURA - MARGEM * 2;
  const meio = LARGURA / 2;
  const sozinho = dados.vencedores.length === 1;
  const mostrados = dados.vencedores.slice(0, 3);
  const fotos = await Promise.all(
    mostrados.map((v) => (v.fotoUrl ? carregarImagem(v.fotoUrl) : Promise.resolve(null))),
  );

  if (sozinho) {
    retrato(ctx, fotos[0] ?? null, mostrados[0]!.nome, cat.cor);
    efeitos(ctx, cat.cor);
  } else {
    palco(ctx, cat.cor);
    const raio = mostrados.length === 2 ? 210 : 170;
    const passo = mostrados.length === 2 ? 460 : 320;
    const inicio = meio - (passo * (mostrados.length - 1)) / 2;
    mostrados.forEach((v, i) =>
      fotoRedonda(ctx, fotos[i] ?? null, v.nome, inicio + i * passo, 600, raio, cat.cor),
    );
  }
  await desenharLogo(ctx);
  escrever(ctx, periodoNoCanto(dados.tipo, dados.titulo), LARGURA - MARGEM, 120, {
    peso: 600,
    tamanho: 26,
    cor: APAGADO,
    largura: 520,
    alinhar: "right",
  });

  manchete(
    ctx,
    cat.cor,
    `${tr(cat.nome).toUpperCase()} ${sufixo(dados.tipo, dados.titulo)}`,
    tr(cat.marca),
  );

  // nome (ou nomes, no empate)
  ctx.save();
  ctx.shadowColor = comAlfa(cat.cor, 0.85);
  ctx.shadowBlur = 36;
  if (sozinho) {
    escrever(ctx, nomeCurto(mostrados[0]!.nome).toUpperCase(), meio, 1290, {
      peso: 900,
      tamanho: 132,
      cor: BRANCO,
      largura: util,
      alinhar: "center",
      minimo: 56,
    });
  } else {
    const nomes = mostrados.map((v) => v.nome.split(/\s+/)[0]!.toUpperCase());
    const resto = dados.vencedores.length - mostrados.length;
    escrever(ctx, nomes.join("  ·  "), meio, 1270, {
      peso: 900,
      tamanho: 96,
      cor: BRANCO,
      largura: util,
      alinhar: "center",
      minimo: 44,
    });
    escrever(
      ctx,
      resto > 0 ? tr("EMPATADOS · E MAIS {{resto}}", { resto }) : tr("EMPATADOS"),
      meio,
      1330,
      {
        peso: 800,
        tamanho: 30,
        cor: cat.cor,
        largura: util,
        alinhar: "center",
      },
    );
  }
  ctx.restore();

  // o número, num quadro grande
  const y = 1420;
  ctx.fillStyle = comAlfa(cat.cor, 0.16);
  retanguloArredondado(ctx, MARGEM, y, util, 220, 36);
  ctx.fill();
  ctx.strokeStyle = comAlfa(cat.cor, 0.75);
  ctx.lineWidth = 3;
  ctx.stroke();
  const [principal, ...extras] = detalheDoDestaque(dados.detalhe).split(" · ");
  escrever(ctx, (principal ?? "").toUpperCase(), meio, y + 130, {
    peso: 900,
    tamanho: 96,
    cor: BRANCO,
    largura: util - 60,
    alinhar: "center",
    minimo: 48,
  });
  if (extras.length) {
    escrever(ctx, extras.join(" · ").toUpperCase(), meio, y + 190, {
      peso: 800,
      tamanho: 32,
      cor: APAGADO,
      largura: util - 60,
      alinhar: "center",
    });
  }

  rodape(ctx, dados.turma, dados.titulo);
  return canvas;
}

/** Capa do story: "OS DESTAQUES DE OUTUBRO" e a lista de quem levou cada categoria. */
export async function desenharCapaDosDestaques(dados: DadosDaCapa): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = await prepararCanvas();
  const util = LARGURA - MARGEM * 2;
  const meio = LARGURA / 2;
  palco(ctx, "#E9BC4B");
  await desenharLogo(ctx);

  escrever(ctx, tr("OS DESTAQUES"), meio, 360, {
    peso: 900,
    tamanho: 120,
    cor: BRANCO,
    largura: util,
    alinhar: "center",
  });
  const de =
    dados.tipo === "liga"
      ? dados.titulo
      : dados.tipo === "ano"
        ? tr("de {{titulo}}", { titulo: dados.titulo })
        : tr("de {{titulo}}", {
            titulo: periodoDoDestaque(dados.tipo, dados.titulo).split(" ")[0],
          });
  escrever(ctx, de.toUpperCase(), meio, 450, {
    peso: 800,
    tamanho: 60,
    cor: "#E9BC4B",
    largura: util,
    alinhar: "center",
    minimo: 32,
  });

  const linhas = dados.linhas.slice(0, 7);
  const altura = 150;
  const inicio = 560;
  linhas.forEach((l, i) => {
    const cat = categoriaDeDestaque(l.categoria);
    const y = inicio + i * (altura + 18);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    retanguloArredondado(ctx, MARGEM, y, util, altura, 30);
    ctx.fill();
    ctx.fillStyle = cat.cor;
    retanguloArredondado(ctx, MARGEM, y, 14, altura, 7);
    ctx.fill();
    escrever(ctx, tr(cat.nome).toUpperCase(), MARGEM + 48, y + 52, {
      peso: 800,
      tamanho: 28,
      cor: cat.cor,
      largura: util - 96,
    });
    const nomes =
      l.nomes.length > 2
        ? tr("{{valor}} e mais {{nomes}}", {
            valor: l.nomes
              .slice(0, 2)
              .map((n) => n.split(/\s+/)[0])
              .join(", "),
            nomes: l.nomes.length - 2,
          })
        : juntarNomes(l.nomes);
    escrever(ctx, nomes, MARGEM + 48, y + 104, {
      peso: 900,
      tamanho: 44,
      cor: BRANCO,
      largura: util * 0.62,
      minimo: 26,
    });
    escrever(
      ctx,
      detalheDoDestaque(l.detalhe).split(" · ")[0] ?? "",
      LARGURA - MARGEM - 36,
      y + 104,
      {
        peso: 800,
        tamanho: 32,
        cor: APAGADO,
        largura: util * 0.3,
        alinhar: "right",
        minimo: 20,
      },
    );
  });

  rodape(ctx, dados.turma, dados.titulo);
  return canvas;
}

export const gerarDestaque = async (dados: DadosDoDestaque) =>
  paraArquivo(await desenharDestaque(dados));
export const gerarCapaDosDestaques = async (dados: DadosDaCapa) =>
  paraArquivo(await desenharCapaDosDestaques(dados));
