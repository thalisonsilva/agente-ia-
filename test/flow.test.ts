import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "node:test";
import type { Agente } from "../src/agent.js";
import fs from "node:fs";
import { montarPerfil, type PerfilEmpresa } from "../src/cliente.js";
import { reconhecerDepartamento } from "../src/departments.js";
import { FluxoAtendimento } from "../src/flow.js";
import { Store } from "../src/store.js";
import { custoEstimado, resumirPorMes } from "../src/uso.js";
import { assinaturaValida, extrairMensagens, type MensagemRecebida, type WhatsAppSender } from "../src/whatsapp.js";

const CLIENTE = "5511988887777";
const ATENDENTE_SUPORTE = "5511911112222";

class WhatsAppFalso implements WhatsAppSender {
  enviadas: { para: string; tipo: string; texto: string }[] = [];
  async enviarTexto(para: string, texto: string) {
    this.enviadas.push({ para, tipo: "texto", texto });
  }
  async enviarMenuDepartamentos(para: string, texto: string) {
    this.enviadas.push({ para, tipo: "menu", texto });
  }
  async enviarAviso(para: string, texto: string) {
    this.enviadas.push({ para, tipo: "aviso", texto });
  }
  async marcarComoLida() {}
  ultimaPara(para: string) {
    return this.enviadas.filter((e) => e.para === para).at(-1);
  }
}

/** IA falsa: pergunta o nome na 1ª vez e abre o protocolo quando o cliente responde. */
const agenteFalso: Agente = {
  async responder(conversa, abrirProtocolo) {
    const ultima = conversa.historico.at(-1)!.texto;
    if (ultima.startsWith("[Escolhi")) return { resposta: "Qual é o seu nome e o problema?", protocoloAberto: null };
    const numero = await abrirProtocolo({
      departamento: conversa.departamento!,
      nome_cliente: "Maria",
      assunto: "Site fora do ar",
      resumo: ultima,
      prioridade: "alta",
    });
    return { resposta: `Protocolo ${numero} aberto!`, protocoloAberto: numero };
  },
};

let contador = 0;
function msg(de: string, texto: string, opcaoId: string | null = null): MensagemRecebida {
  return { id: `wamid.${++contador}`, de, nome: "Maria", texto, opcaoId, tipo: opcaoId ? "interactive" : "text" };
}

const CLIENTE_JSON = JSON.parse(fs.readFileSync(new URL("../cliente.json", import.meta.url), "utf8"));
const EIGHTVISION = montarPerfil(CLIENTE_JSON, { ATENDENTE_SUPORTE });

function criarFluxo(empresa: PerfilEmpresa = EIGHTVISION) {
  const store = new Store(null);
  const wa = new WhatsAppFalso();
  const fluxo = new FluxoAtendimento(store, wa, agenteFalso, { empresa, horasExpiracao: 24 });
  return { store, wa, fluxo };
}

test("fluxo completo: menu -> departamento -> protocolo -> atendente responde -> encerra", async () => {
  const { store, wa, fluxo } = criarFluxo();

  await fluxo.processar(msg(CLIENTE, "Oi"));
  assert.equal(wa.ultimaPara(CLIENTE)?.tipo, "menu");

  await fluxo.processar(msg(CLIENTE, "3. Suporte Técnico", "dep:suporte"));
  assert.equal(wa.ultimaPara(CLIENTE)?.texto, "Qual é o seu nome e o problema?");
  assert.equal(store.obterConversa(CLIENTE)?.etapa, "triagem");

  await fluxo.processar(msg(CLIENTE, "Maria, meu site caiu"));
  const conversa = store.obterConversa(CLIENTE)!;
  assert.equal(conversa.etapa, "humano");
  assert.match(conversa.protocolo!, /^EV-\d{8}-0001$/);
  assert.match(wa.ultimaPara(CLIENTE)!.texto, /Protocolo EV-/);
  const aviso = wa.ultimaPara(ATENDENTE_SUPORTE)!;
  assert.equal(aviso.tipo, "aviso");
  assert.match(aviso.texto, /Novo atendimento — Suporte Técnico/);
  assert.match(aviso.texto, /meu site caiu/);

  // Mensagem do cliente agora vai para o atendente
  await fluxo.processar(msg(CLIENTE, "Alguma novidade?"));
  assert.match(wa.ultimaPara(ATENDENTE_SUPORTE)!.texto, /Alguma novidade\?/);

  // Atendente responde pelo número da empresa
  const p = conversa.protocolo!;
  await fluxo.processar(msg(ATENDENTE_SUPORTE, `/r ${p} Olá Maria, já estamos verificando.`));
  assert.match(wa.ultimaPara(CLIENTE)!.texto, /Suporte Técnico:\*\nOlá Maria, já estamos verificando\./);

  // Atendente encerra
  await fluxo.processar(msg(ATENDENTE_SUPORTE, `/fim ${p}`));
  assert.equal(store.obterProtocolo(p)?.status, "encerrado");
  assert.equal(store.obterConversa(CLIENTE), undefined);
  assert.match(wa.ultimaPara(CLIENTE)!.texto, /foi encerrado/);
});

test("texto que não é departamento reenvia o menu; número digitado funciona", async () => {
  const { store, wa, fluxo } = criarFluxo();
  await fluxo.processar(msg(CLIENTE, "Olá"));
  await fluxo.processar(msg(CLIENTE, "quero falar sobre um projeto"));
  assert.equal(wa.ultimaPara(CLIENTE)?.tipo, "menu");
  await fluxo.processar(msg(CLIENTE, "1"));
  assert.equal(store.obterConversa(CLIENTE)?.departamento, "comercial");
});

test("mensagem repetida (reenvio da Meta) é ignorada", async () => {
  const { wa, fluxo } = criarFluxo();
  const m = msg(CLIENTE, "Oi");
  await fluxo.processar(m);
  await fluxo.processar(m);
  assert.equal(wa.enviadas.length, 1);
});

test("atendente não pode mexer em protocolo de outro departamento", async () => {
  const { wa, fluxo } = criarFluxo();
  await fluxo.processar(msg(ATENDENTE_SUPORTE, "/fim EV-20260101-0001"));
  assert.match(wa.ultimaPara(ATENDENTE_SUPORTE)!.texto, /não encontrado/);
});

test("reconhecerDepartamento", () => {
  const lista = EIGHTVISION.departamentos;
  assert.equal(reconhecerDepartamento(lista, "2")?.id, "financeiro");
  assert.equal(reconhecerDepartamento(lista, "Técnico")?.id, "suporte");
  assert.equal(reconhecerDepartamento(lista, "geral")?.id, "atendimento");
  assert.equal(reconhecerDepartamento(lista, "banana"), undefined);
});

const CLINICA = montarPerfil({
  nome: "Clínica Sorriso",
  apresentacao: "clínica odontológica em Campinas",
  prefixoProtocolo: "CS",
  mensagens: { encerramento: "A {empresa} agradece o contato!" },
  departamentos: [
    { id: "agendamento", nome: "Agendamento", descricao: "Marcar ou remarcar consultas", orientacaoIA: "Pergunte o dia preferido.", atendente: "+55 (19) 97777-0000" },
    { id: "financeiro", nome: "Financeiro", descricao: "Pagamentos", orientacaoIA: "Pergunte o CPF." },
  ],
});

test("outro cliente: nome, departamentos, prefixo do protocolo e mensagens vêm do cliente.json", async () => {
  const { store, wa, fluxo } = criarFluxo(CLINICA);
  const atendente = "5519977770000";

  await fluxo.processar(msg(CLIENTE, "Oi"));
  const menu = wa.ultimaPara(CLIENTE)!;
  assert.equal(menu.tipo, "menu");
  assert.match(menu.texto, /Clínica Sorriso/);
  assert.match(menu.texto, /1\. Agendamento\n2\. Financeiro$/);
  assert.doesNotMatch(menu.texto, /Eightvision/);

  await fluxo.processar(msg(CLIENTE, "agendamento"));
  await fluxo.processar(msg(CLIENTE, "Maria, quero marcar limpeza"));
  const p = store.obterConversa(CLIENTE)!.protocolo!;
  assert.match(p, /^CS-\d{8}-0001$/);
  assert.match(wa.ultimaPara(atendente)!.texto, /Novo atendimento — Agendamento/);

  await fluxo.processar(msg(atendente, `/r ${p} Pode ser sexta às 10h?`));
  assert.match(wa.ultimaPara(CLIENTE)!.texto, /^\*Clínica Sorriso — Agendamento:\*/);

  await fluxo.processar(msg(atendente, `/fim ${p}`));
  assert.match(wa.ultimaPara(CLIENTE)!.texto, /A Clínica Sorriso agradece o contato!/);
});

test("montarPerfil: numera opções, aplica ATENDENTE_<ID> do ambiente e recusa configuração inválida", () => {
  assert.deepEqual(CLINICA.departamentos.map((d) => d.opcao), ["1", "2"]);
  assert.equal(CLINICA.atendentes.agendamento, "5519977770000");
  assert.equal(CLINICA.atendentes.financeiro, null);
  assert.equal(EIGHTVISION.atendentes.suporte, ATENDENTE_SUPORTE);

  const base = { nome: "X", apresentacao: "loja", prefixoProtocolo: "X", departamentos: [] as unknown[] };
  const dep = { id: "vendas", nome: "Vendas", descricao: "d", orientacaoIA: "o" };
  assert.throws(() => montarPerfil(base), /cliente.json inválido/);
  assert.throws(() => montarPerfil({ ...base, departamentos: [dep, dep] }), /repetido/);
  assert.throws(() => montarPerfil({ ...base, prefixoProtocolo: "ev", departamentos: [dep] }), /prefixoProtocolo/);
  const comEnv = montarPerfil({ ...base, departamentos: [{ ...dep, atendente: "551100" }] }, { ATENDENTE_VENDAS: "+55 11 2222" });
  assert.equal(comEnv.atendentes.vendas, "55112222");
});

test("relatório de uso: soma tokens por mês e estima o custo", () => {
  const r = (data: string, modelo: string) => ({ data, modelo, entrada: 1_000_000, saida: 100_000, cacheLeitura: 1_000_000, cacheEscrita: 0 });
  // Opus 5.5: 1M entrada (US$ 4) + 1M cache lido (US$ 0,20) + 100 mil saída (US$ 2)
  assert.ok(Math.abs(custoEstimado(r("2026-12-01T00:00:00Z", "claude-opus-5-5"))! - 6.2) < 1e-9);
  const meses = resumirPorMes([
    r("2026-11-30T23:00:00Z", "claude-opus-5-5"),
    r("2026-12-01T10:00:00Z", "claude-opus-5-5"),
    r("2026-12-02T10:00:00Z", "modelo-desconhecido"),
  ]);
  assert.deepEqual(meses.map((m) => [m.mes, m.chamadas]), [["2026-11", 1], ["2026-12", 2]]);
  assert.deepEqual(meses[1].modelosSemPreco, ["modelo-desconhecido"]);
  assert.ok(Math.abs(meses[1].custoUsd - 6.2) < 1e-9);
});

test("extrairMensagens e assinatura do webhook", () => {
  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: CLIENTE, profile: { name: "Maria" } }],
              messages: [
                {
                  id: "wamid.X",
                  from: CLIENTE,
                  type: "interactive",
                  interactive: { type: "list_reply", list_reply: { id: "dep:suporte", title: "3. Suporte" } },
                },
              ],
            },
          },
        ],
      },
    ],
  };
  const [m] = extrairMensagens(payload);
  assert.deepEqual(m, { id: "wamid.X", de: CLIENTE, nome: "Maria", texto: "3. Suporte", opcaoId: "dep:suporte", tipo: "interactive" });

  const corpo = Buffer.from(JSON.stringify(payload));
  const assinatura = "sha256=" + crypto.createHmac("sha256", "segredo").update(corpo).digest("hex");
  assert.equal(assinaturaValida(corpo, assinatura, "segredo"), true);
  assert.equal(assinaturaValida(corpo, assinatura, "outro"), false);
  assert.equal(assinaturaValida(corpo, "sha256=zz", "segredo"), false);
  assert.equal(assinaturaValida(corpo, undefined, "segredo"), false);
});

test("AgenteClaude usa o perfil no prompt e registra o consumo de tokens", async () => {
  const { AgenteClaude } = await import("../src/agent.js");
  const pedidos: any[] = [];
  const clienteFalso = {
    beta: {
      messages: {
        async create(pedido: any) {
          pedidos.push(pedido);
          return {
            model: "claude-opus-5-5",
            stop_reason: "end_turn",
            content: [{ type: "text", text: "Olá! Qual o seu nome?" }],
            usage: { input_tokens: 50, output_tokens: 20, cache_read_input_tokens: 3000, cache_creation_input_tokens: 0 },
          };
        },
      },
    },
  };
  const registros: unknown[] = [];
  const agente = new AgenteClaude("claude-opus-5-5", "low", CLINICA, "./nao-existe.md", { registrar: (m, u) => registros.push([m, u]) }, clienteFalso as any);
  const r = await agente.responder(
    { cliente: CLIENTE, nome: null, etapa: "triagem", departamento: "agendamento", historico: [{ papel: "cliente", texto: "oi" }], protocolo: null, atualizadaEm: "" } as any,
    async () => "CS-1",
  );
  assert.equal(r.resposta, "Olá! Qual o seu nome?");
  assert.match(pedidos[0].system[0].text, /assistente virtual de atendimento da Clínica Sorriso, clínica odontológica em Campinas/);
  assert.doesNotMatch(pedidos[0].system[0].text, /Eightvision/);
  assert.deepEqual(pedidos[0].tools[0].input_schema.properties.departamento.enum, ["agendamento", "financeiro"]);
  assert.equal(registros.length, 1);
});

test("o cliente.json de exemplo é válido", () => {
  const exemplo = JSON.parse(fs.readFileSync(new URL("../clientes/exemplo/cliente.json", import.meta.url), "utf8"));
  const perfil = montarPerfil(exemplo);
  assert.equal(perfil.prefixoProtocolo, "CE");
  assert.equal(perfil.atendentes.agendamento, null);
});
