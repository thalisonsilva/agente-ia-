import "dotenv/config";
import { carregarPerfil, normalizarNumero, type PerfilEmpresa } from "./cliente.js";

export { normalizarNumero };

function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${nome} (veja o arquivo .env.example)`);
  }
  return valor;
}

function opcional(nome: string, padrao: string): string {
  return process.env[nome] || padrao;
}

export interface Config {
  porta: number;
  whatsapp: {
    token: string;
    phoneNumberId: string;
    verifyToken: string;
    appSecret: string | null;
    graphVersion: string;
    /** Template aprovado na Meta para avisar atendentes fora da janela de 24h (opcional). */
    templateAviso: string | null;
    templateIdioma: string;
  };
  claude: {
    modelo: string;
    esforco: "low" | "medium" | "high" | "xhigh" | "max";
  };
  /** Empresa atendida: nome, departamentos, atendentes e mensagens (cliente.json). */
  empresa: PerfilEmpresa;
  /** Arquivo com as informações da empresa que a IA usa nas respostas. */
  arquivoEmpresa: string;
  /** Arquivo onde o consumo de tokens da IA é registrado (uma linha por chamada). */
  arquivoUso: string;
  /** Horas sem mensagens até a conversa voltar ao menu inicial. */
  horasExpiracao: number;
  arquivoDados: string;
}

export function carregarConfig(): Config {
  const esforco = opcional("CLAUDE_ESFORCO", "low");
  if (!["low", "medium", "high", "xhigh", "max"].includes(esforco)) {
    throw new Error(`CLAUDE_ESFORCO inválido: ${esforco}`);
  }

  return {
    porta: Number(opcional("PORT", "3000")),
    whatsapp: {
      token: obrigatoria("WHATSAPP_TOKEN"),
      phoneNumberId: obrigatoria("WHATSAPP_PHONE_NUMBER_ID"),
      verifyToken: obrigatoria("WHATSAPP_VERIFY_TOKEN"),
      appSecret: process.env.WHATSAPP_APP_SECRET || null,
      graphVersion: opcional("WHATSAPP_GRAPH_VERSION", "v23.0"),
      templateAviso: process.env.WHATSAPP_TEMPLATE_AVISO || null,
      templateIdioma: opcional("WHATSAPP_TEMPLATE_IDIOMA", "pt_BR"),
    },
    claude: {
      modelo: opcional("CLAUDE_MODELO", "claude-opus-5-5"),
      esforco: esforco as Config["claude"]["esforco"],
    },
    empresa: carregarPerfil(opcional("ARQUIVO_CLIENTE", "./cliente.json")),
    arquivoEmpresa: opcional("ARQUIVO_EMPRESA", "./empresa.md"),
    arquivoUso: opcional("ARQUIVO_USO", "./data/uso.jsonl"),
    horasExpiracao: Number(opcional("HORAS_EXPIRACAO_CONVERSA", "24")),
    arquivoDados: opcional("ARQUIVO_DADOS", "./data/banco.json"),
  };
}
