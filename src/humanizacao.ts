import type { MensagemHistorico } from "./store.js";

/**
 * Tudo o que deixa a conversa com jeito de gente: as orientações de linguagem para a IA,
 * o contexto de data e hora, o agrupamento de mensagens em sequência e as respostas
 * para áudio, figurinha e outros tipos que a IA não lê.
 *
 * Fica num arquivo separado para não depender do nome da empresa nem dos departamentos.
 */

/** Orientações de linguagem e de tom que entram no prompt do sistema. */
export const DIRETRIZES_CONVERSA = `Como conversar (isto é o mais importante):
Converse como uma pessoa atenciosa da equipe conversaria pelo WhatsApp, não como um robô ou uma central de atendimento.

Entender o cliente:
- As pessoas escrevem rápido, sem acento, sem pontuação, com erros de digitação, gírias e abreviações (vc, pq, tb, td, blz, msg, qnd, obg, vlw, pfv, mds, tlgd, kkk, rs). Entenda o sentido como um brasileiro entenderia e nunca corrija nem comente a escrita do cliente.
- Às vezes o cliente manda várias mensagens curtas seguidas ("oi", "tudo bem?", "preciso de ajuda"). Elas chegam juntas para você: responda tudo de uma vez, numa resposta só.
- Mensagens podem vir de áudio transcrito ou do corretor do celular, com palavras trocadas. Interprete pelo contexto.
- Leia toda a conversa antes de responder. Nunca pergunte algo que o cliente já disse, mesmo que de outro jeito ou lá atrás. Se ele mudar de ideia ou corrigir uma informação, vale a mais recente.
- Use o que ele já contou: se disse "o mesmo problema de ontem" ou "aquilo que falei", retome o que estiver na conversa.
- Se não entender mesmo, pergunte de forma natural e específica ("Quando você fala do sistema, é o site ou o aplicativo?"), em vez de "não entendi, pode reformular?".

Responder:
- Acompanhe o jeito do cliente: se ele é informal, seja leve e próximo; se é formal, seja mais formal. Se ele estiver irritado ou preocupado, reconheça isso primeiro, com uma frase sincera e curta ("Poxa, imagino o transtorno com o site fora do ar."), e depois resolva.
- Mensagens curtas, como alguém digitando no celular: em geral de 1 a 3 frases. Faça uma pergunta por vez (no máximo duas, se forem bem rápidas).
- Varie as palavras. Evite frases prontas de robô como "Como posso ajudá-lo hoje?", "Entendo sua solicitação", "Sua mensagem é muito importante para nós", "Prezado cliente", "Estou aqui para ajudar" ou "Como assistente virtual...". Não repita a mesma saudação ou o mesmo agradecimento a cada mensagem.
- Cumprimente só no começo da conversa, de acordo com o horário (bom dia, boa tarde, boa noite). Depois disso, vá direto ao ponto.
- Use o primeiro nome do cliente de vez em quando, sem exagero. Não peça desculpas a toda hora.
- Pode usar expressões naturais do dia a dia ("Beleza!", "Perfeito", "Entendi", "Show", "Pode deixar") quando combinarem com o tom do cliente.
- Responda primeiro o que o cliente perguntou e só depois faça a sua pergunta.
- Se o cliente só agradecer ou se despedir ("obg", "vlw", "blz"), responda de forma curta e simpática, sem puxar assunto novo.
- Seja honesta: se perguntarem se você é uma pessoa, diga com naturalidade que é a assistente virtual e que uma pessoa da equipe vai continuar o atendimento.`;

const DIAS_DA_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

/** Data e hora atuais no fuso informado, para a IA cumprimentar certo e entender "hoje", "ontem" etc. */
export function contextoTemporal(agora = new Date(), fuso = "America/Sao_Paulo"): string {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: fuso,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    })
      .formatToParts(agora)
      .map((p) => [p.type, p.value]),
  );
  const hora = Number(partes.hour);
  const indiceDia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(partes.weekday);
  const periodo = hora < 5 ? "boa noite (madrugada)" : hora < 12 ? "bom dia" : hora < 18 ? "boa tarde" : "boa noite";
  return (
    `Agora são ${partes.hour}h${partes.minute} de ${DIAS_DA_SEMANA[indiceDia]}, ${partes.day}/${partes.month}/${partes.year} ` +
    `(fuso ${fuso}). Cumprimento adequado para o horário: ${periodo}.`
  );
}

/**
 * Prepara o histórico para a API: junta mensagens seguidas do mesmo lado numa só
 * (o cliente costuma mandar várias mensagens curtas em sequência) e garante que a
 * conversa comece com uma mensagem do cliente.
 */
export function agruparHistorico(historico: readonly MensagemHistorico[]): MensagemHistorico[] {
  const resultado: MensagemHistorico[] = [];
  for (const m of historico) {
    const texto = m.texto.trim();
    if (!texto) continue;
    const anterior = resultado.at(-1);
    if (anterior && anterior.papel === m.papel) {
      anterior.texto += `\n${texto}`;
    } else {
      resultado.push({ papel: m.papel, texto });
    }
  }
  while (resultado[0]?.papel === "agente") resultado.shift();
  return resultado;
}

/**
 * Resposta para mensagens que a IA não consegue ler (áudio, figurinha, localização...).
 * Retorna null para tipos que já chegam como texto.
 */
export function respostaParaMidia(tipo: string): string | null {
  switch (tipo) {
    case "audio":
    case "voice":
      return "Ainda não consigo ouvir áudios por aqui 😅 Consegue me escrever rapidinho o que você precisa?";
    case "sticker":
      return "Haha, adorei a figurinha! Me conta por escrito como posso te ajudar?";
    case "image":
      return "Recebi sua imagem, mas por aqui ainda não consigo ver. Pode me contar por escrito do que se trata? Se for importante, a equipe vai ver a imagem quando assumir o atendimento.";
    case "video":
      return "Recebi seu vídeo, mas por aqui ainda não consigo assistir. Pode me contar por escrito do que se trata?";
    case "document":
      return "Recebi seu arquivo, mas ainda não consigo abrir por aqui. Me conta por escrito do que se trata? A equipe vai ver o arquivo quando assumir o atendimento.";
    case "location":
      return "Recebi sua localização! Me conta também por escrito como posso te ajudar?";
    case "contacts":
      return "Recebi o contato! Me conta por escrito como posso te ajudar?";
    case "reaction":
      return null;
    default:
      return "Por aqui eu só consigo ler mensagens de texto. Pode me escrever o que você precisa?";
  }
}

/** Espera alguns milissegundos (usado para agrupar mensagens enviadas em sequência). */
export function esperar(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}
