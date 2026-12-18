/**
 * Mostra o consumo da IA por mês e o custo estimado em US$.
 * Uso: npm run uso            (lê data/uso.jsonl)
 *      npm run uso -- outro/arquivo.jsonl
 */
import { lerRegistros, resumirPorMes } from "./uso.js";

const arquivo = process.argv[2] || process.env.ARQUIVO_USO || "./data/uso.jsonl";
const meses = resumirPorMes(lerRegistros(arquivo));

if (meses.length === 0) {
  console.log(`Nenhum consumo registrado em ${arquivo}.`);
} else {
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  console.log(`Consumo da IA (${arquivo})\n`);
  for (const m of meses) {
    console.log(
      `${m.mes}: ${fmt(m.chamadas)} chamadas | entrada ${fmt(m.entrada)} | cache lido ${fmt(m.cacheLeitura)} | ` +
        `cache gravado ${fmt(m.cacheEscrita)} | saída ${fmt(m.saida)} tokens | custo estimado US$ ${m.custoUsd.toFixed(2)}`,
    );
    if (m.modelosSemPreco.length) console.log(`  (sem preço cadastrado para: ${m.modelosSemPreco.join(", ")})`);
  }
}
