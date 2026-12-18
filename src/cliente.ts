import fs from "node:fs";
import { z } from "zod";
import type { Departamento, DepartamentoId } from "./departments.js";

/**
 * Configuração da empresa atendida por esta cópia do agente (arquivo cliente.json).
 * Para atender outro negócio, basta trocar este arquivo e o empresa.md; o código é o mesmo.
 */
const DepartamentoSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/, "use só letras minúsculas, números e _ (ex.: suporte_tecnico)"),
  nome: z.string().min(1).max(20),
  descricao: z.string().min(1).max(72),
  orientacaoIA: z.string().min(1),
  /** WhatsApp do atendente (DDI + DDD + número). A variável ATENDENTE_<ID> tem prioridade. */
  atendente: z.string().optional(),
});

const ClienteSchema = z.object({
  nome: z.string().min(1).max(60),
  /** Como a IA apresenta a empresa, ex.: "clínica odontológica em Campinas (site: www.exemplo.com.br)". */
  apresentacao: z.string().min(1),
  /** Prefixo dos protocolos, ex.: "EV" gera EV-20261218-0001. */
  prefixoProtocolo: z.string().regex(/^[A-Z0-9]{1,6}$/, "use de 1 a 6 letras maiúsculas ou números"),
  /** Regras de tom de voz ou restrições específicas deste cliente, acrescentadas ao prompt. */
  regrasExtras: z.string().default(""),
  mensagens: z
    .object({
      boasVindas: z.string().min(1).optional(),
      encerramento: z.string().min(1).optional(),
    })
    .default({}),
  // O WhatsApp mostra no máximo 10 opções numa lista.
  departamentos: z.array(DepartamentoSchema).min(1).max(10),
});

export interface PerfilEmpresa {
  nome: string;
  apresentacao: string;
  prefixoProtocolo: string;
  regrasExtras: string;
  departamentos: Departamento[];
  /** Número do atendente de cada departamento (null = sem atendente). */
  atendentes: Record<DepartamentoId, string | null>;
  /** Texto de boas-vindas (antes da lista de departamentos). */
  boasVindas: string;
  /** Frase final da mensagem de encerramento do protocolo. */
  encerramento: string;
}

const BOAS_VINDAS_PADRAO = "Bem-vindo(a) à *{empresa}*.\n\nSou a assistente virtual e vou direcionar o seu atendimento.";
const ENCERRAMENTO_PADRAO = "Obrigado por falar com a {empresa}!";

export function normalizarNumero(numero: string): string {
  return numero.replace(/\D/g, "");
}

/** Valida o conteúdo do cliente.json e monta o perfil usado pelo agente. */
export function montarPerfil(dados: unknown, env: NodeJS.ProcessEnv = {}): PerfilEmpresa {
  const resultado = ClienteSchema.safeParse(dados);
  if (!resultado.success) {
    throw new Error(`cliente.json inválido:\n${z.prettifyError(resultado.error)}`);
  }
  const c = resultado.data;

  const ids = new Set<string>();
  for (const d of c.departamentos) {
    if (ids.has(d.id)) throw new Error(`cliente.json inválido: departamento "${d.id}" repetido`);
    ids.add(d.id);
  }

  const departamentos: Departamento[] = c.departamentos.map((d, i) => ({
    id: d.id,
    opcao: String(i + 1),
    nome: d.nome,
    descricao: d.descricao,
    orientacaoIA: d.orientacaoIA,
  }));

  const atendentes: Record<DepartamentoId, string | null> = {};
  for (const d of c.departamentos) {
    const numero = env[`ATENDENTE_${d.id.toUpperCase()}`] || d.atendente;
    atendentes[d.id] = numero ? normalizarNumero(numero) : null;
  }

  const trocarNome = (texto: string) => texto.replaceAll("{empresa}", c.nome);
  return {
    nome: c.nome,
    apresentacao: c.apresentacao,
    prefixoProtocolo: c.prefixoProtocolo,
    regrasExtras: c.regrasExtras.trim(),
    departamentos,
    atendentes,
    boasVindas: trocarNome(c.mensagens.boasVindas ?? BOAS_VINDAS_PADRAO),
    encerramento: trocarNome(c.mensagens.encerramento ?? ENCERRAMENTO_PADRAO),
  };
}

export function carregarPerfil(arquivo: string, env: NodeJS.ProcessEnv = process.env): PerfilEmpresa {
  if (!fs.existsSync(arquivo)) {
    throw new Error(`Arquivo de configuração do cliente não encontrado: ${arquivo} (veja docs/NOVO-CLIENTE.md)`);
  }
  return montarPerfil(JSON.parse(fs.readFileSync(arquivo, "utf8")), env);
}
