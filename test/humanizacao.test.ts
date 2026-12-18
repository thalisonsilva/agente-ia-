import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { AgenteClaude } from "../src/agent.js";
import { DIRETRIZES_CONVERSA, agruparHistorico, contextoTemporal, respostaParaMidia } from "../src/humanizacao.js";
import type { Conversa } from "../src/store.js";

test("agruparHistorico junta mensagens seguidas do mesmo lado e começa pelo cliente", () => {
  const agrupado = agruparHistorico([
    { papel: "agente", texto: "mensagem antiga do agente" },
    { papel: "cliente", texto: "oi" },
    { papel: "cliente", texto: "  tudo bem?  " },
    { papel: "cliente", texto: "" },
    { papel: "cliente", texto: "preciso da 2 via do boleto" },
    { papel: "agente", texto: "Claro! Qual o nome da empresa?" },
    { papel: "cliente", texto: "padaria do ze" },
  ]);
  assert.deepEqual(agrupado, [
    { papel: "cliente", texto: "oi\ntudo bem?\npreciso da 2 via do boleto" },
    { papel: "agente", texto: "Claro! Qual o nome da empresa?" },
    { papel: "cliente", texto: "padaria do ze" },
  ]);
});

test("agruparHistorico não altera o histórico original", () => {
  const historico = [
    { papel: "cliente" as const, texto: "oi" },
    { papel: "cliente" as const, texto: "td bem" },
  ];
  agruparHistorico(historico);
  assert.equal(historico[0].texto, "oi");
});

test("contextoTemporal usa o horário de Brasília e sugere o cumprimento", () => {
  const tarde = contextoTemporal(new Date("2026-12-18T17:02:00Z"));
  assert.match(tarde, /14h02 de sexta-feira, 18\/12\/2026/);
  assert.match(tarde, /boa tarde/);
  assert.match(contextoTemporal(new Date("2026-12-18T11:30:00Z")), /08h30 .*bom dia/);
  assert.match(contextoTemporal(new Date("2026-12-18T23:15:00Z")), /20h15 .*boa noite/);
});

test("respostaParaMidia responde de forma natural e ignora reações", () => {
  assert.match(respostaParaMidia("audio")!, /não consigo ouvir áudios/);
  assert.match(respostaParaMidia("sticker")!, /figurinha/);
  assert.equal(respostaParaMidia("reaction"), null);
  assert.ok(respostaParaMidia("tipo_novo"));
});

test("o agente manda as diretrizes de conversa, a hora atual e o histórico agrupado para a IA", async () => {
  const chamadas: any[] = [];
  const clienteFalso = {
    beta: {
      messages: {
        async create(params: any) {
          chamadas.push(params);
          return { stop_reason: "end_turn", content: [{ type: "text", text: "Boa tarde, Zé! Já vejo isso pra você." }] };
        },
      },
    },
  } as unknown as Anthropic;

  const agente = new AgenteClaude("claude-opus-5-5", "low", "./empresa.md", clienteFalso);
  const conversa: Conversa = {
    cliente: "5511988887777",
    nome: "Zé",
    etapa: "triagem",
    departamento: "financeiro",
    historico: [
      { papel: "cliente", texto: "[Escolhi no menu o departamento: Financeiro]" },
      { papel: "agente", texto: "Oi, Zé! Me conta o que precisa." },
      { papel: "cliente", texto: "oi" },
      { papel: "cliente", texto: "preciso da segunda via do boleto pfv" },
    ],
    protocolo: null,
    atualizadaEm: "",
  };

  const resultado = await agente.responder(conversa, async () => "EV-1");
  assert.equal(resultado.resposta, "Boa tarde, Zé! Já vejo isso pra você.");

  const params = chamadas[0];
  assert.ok(params.system[0].text.includes(DIRETRIZES_CONVERSA));
  assert.match(params.system[1].text, /Agora são \d{2}h\d{2}/);
  assert.equal(params.messages.length, 3);
  assert.deepEqual(params.messages[2], { role: "user", content: "oi\npreciso da segunda via do boleto pfv" });
});
