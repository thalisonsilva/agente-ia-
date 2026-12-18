/** Identificador do departamento (ex.: "comercial"). Definido no cliente.json. */
export type DepartamentoId = string;

export interface Departamento {
  id: DepartamentoId;
  /** Número mostrado no menu (o cliente também pode digitar esse número). */
  opcao: string;
  nome: string;
  /** Texto curto que aparece na lista do WhatsApp (máx. 72 caracteres). */
  descricao: string;
  /** Orientações para a IA sobre o que perguntar nesse departamento. */
  orientacaoIA: string;
}

export function buscarDepartamento(lista: readonly Departamento[], id: string): Departamento | undefined {
  return lista.find((d) => d.id === id);
}

function semAcento(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Reconhece a escolha quando o cliente digita "1", "suporte", "financeiro" etc. em vez de usar a lista. */
export function reconhecerDepartamento(lista: readonly Departamento[], texto: string): Departamento | undefined {
  const t = semAcento(texto);
  return lista.find((d) => {
    const nome = semAcento(d.nome);
    return t === d.opcao || t === d.id || t === nome || nome.split(" ").includes(t);
  });
}
