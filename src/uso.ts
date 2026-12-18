import fs from "node:fs";
import path from "node:path";

/** Uma chamada ao Claude, gravada como uma linha JSON em data/uso.jsonl. */
export interface RegistroUso {
  data: string;
  modelo: string;
  entrada: number;
  saida: number;
  cacheLeitura: number;
  cacheEscrita: number;
}

/** Campos de `usage` da resposta da API que interessam aqui. */
export interface UsoApi {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

/** Recebe o consumo de cada chamada à IA. Uma interface para facilitar testes. */
export interface RegistradorUso {
  registrar(modelo: string, uso: UsoApi): void;
}

/** Acrescenta uma linha por chamada ao arquivo de uso. Falhas de gravação não param o atendimento. */
export class ArquivoUso implements RegistradorUso {
  constructor(private readonly arquivo: string | null) {}

  registrar(modelo: string, uso: UsoApi): void {
    if (!this.arquivo) return;
    const registro: RegistroUso = {
      data: new Date().toISOString(),
      modelo,
      entrada: uso.input_tokens,
      saida: uso.output_tokens,
      cacheLeitura: uso.cache_read_input_tokens ?? 0,
      cacheEscrita: uso.cache_creation_input_tokens ?? 0,
    };
    try {
      fs.mkdirSync(path.dirname(this.arquivo), { recursive: true });
      fs.appendFileSync(this.arquivo, JSON.stringify(registro) + "\n");
    } catch (erro) {
      console.error("Falha ao registrar uso da IA:", erro);
    }
  }
}

/**
 * Preço em US$ por milhão de tokens (tabela da Anthropic em dez/2026; confira em
 * https://www.anthropic.com/pricing antes de usar para cobrança). Escrita em cache = 1,25x a entrada.
 */
const PRECOS: Record<string, { entrada: number; saida: number; cacheLeitura: number }> = {
  "claude-opus-5-5": { entrada: 4, saida: 20, cacheLeitura: 0.2 },
  "claude-sonnet-5-5": { entrada: 2, saida: 10, cacheLeitura: 0.1 },
  "claude-haiku-5-5": { entrada: 0.1, saida: 0.5, cacheLeitura: 0.01 },
};

/** Custo estimado em US$ de um registro, ou null se o modelo não estiver na tabela. */
export function custoEstimado(r: RegistroUso): number | null {
  const preco = Object.entries(PRECOS).find(([modelo]) => r.modelo.startsWith(modelo))?.[1];
  if (!preco) return null;
  return (
    (r.entrada * preco.entrada +
      r.cacheEscrita * preco.entrada * 1.25 +
      r.cacheLeitura * preco.cacheLeitura +
      r.saida * preco.saida) /
    1_000_000
  );
}

export interface ResumoMes {
  mes: string;
  chamadas: number;
  entrada: number;
  saida: number;
  cacheLeitura: number;
  cacheEscrita: number;
  custoUsd: number;
  modelosSemPreco: string[];
}

/** Agrupa os registros por mês (AAAA-MM). */
export function resumirPorMes(registros: RegistroUso[]): ResumoMes[] {
  const meses = new Map<string, ResumoMes>();
  for (const r of registros) {
    const mes = r.data.slice(0, 7);
    let m = meses.get(mes);
    if (!m) {
      m = { mes, chamadas: 0, entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0, custoUsd: 0, modelosSemPreco: [] };
      meses.set(mes, m);
    }
    m.chamadas++;
    m.entrada += r.entrada;
    m.saida += r.saida;
    m.cacheLeitura += r.cacheLeitura;
    m.cacheEscrita += r.cacheEscrita;
    const custo = custoEstimado(r);
    if (custo === null) {
      if (!m.modelosSemPreco.includes(r.modelo)) m.modelosSemPreco.push(r.modelo);
    } else {
      m.custoUsd += custo;
    }
  }
  return [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}

export function lerRegistros(arquivo: string): RegistroUso[] {
  if (!fs.existsSync(arquivo)) return [];
  return fs
    .readFileSync(arquivo, "utf8")
    .split("\n")
    .filter((linha) => linha.trim())
    .map((linha) => JSON.parse(linha) as RegistroUso);
}
