# Colocar o agente para um novo cliente

Cada cliente roda a **sua própria cópia** do agente: um serviço separado na Railway (ou no servidor próprio),
com o número de WhatsApp dele, os departamentos dele e os dados guardados à parte.
O código é o mesmo para todos; o que muda é uma pasta de configuração e as variáveis de ambiente.

Tempo estimado: 1 a 2 horas por cliente, a maior parte esperando a Meta.

## 1. Reunir as informações com o cliente

- Nome da empresa, ramo, cidade e site.
- Serviços, horários, endereço, formas de pagamento e perguntas frequentes (vão para o `empresa.md`).
- Departamentos (até 10) e, para cada um, o que a IA deve perguntar e o WhatsApp do atendente.
- Regras de tom de voz ou assuntos proibidos (ex.: "não fale de preço").
- Um número de telefone que **não** esteja em uso no app do WhatsApp (ou que ele aceite migrar para a API).

## 2. Criar a pasta do cliente

1. Copie `clientes/exemplo/` para `clientes/<nome-do-cliente>/` (ex.: `clientes/clinica-sorriso/`).
2. Edite `clientes/<nome-do-cliente>/cliente.json`:

| Campo | O que é |
|---|---|
| `nome` | Nome que aparece no menu e nas mensagens (até 60 caracteres) |
| `apresentacao` | Como a IA descreve a empresa, ex.: "clínica odontológica em Campinas (site: ...)" |
| `prefixoProtocolo` | 1 a 6 letras maiúsculas ou números. `CS` gera `CS-20261218-0001` |
| `regrasExtras` | Regras extras para a IA (tom de voz, assuntos proibidos). Pode ficar vazio |
| `mensagens.boasVindas` | Texto antes da lista de departamentos. `{empresa}` vira o nome |
| `mensagens.encerramento` | Frase enviada quando o atendente encerra o protocolo |
| `departamentos[].id` | Identificador sem acento e sem espaço (`agendamento`, `suporte_tecnico`) |
| `departamentos[].nome` | Nome no menu (até 20 caracteres) |
| `departamentos[].descricao` | Linha de ajuda na lista do WhatsApp (até 72 caracteres) |
| `departamentos[].orientacaoIA` | O que a IA deve perguntar nesse departamento |
| `departamentos[].atendente` | WhatsApp do atendente, com DDI e DDD. Pode ficar vazio e ir para a variável `ATENDENTE_<ID>` |

3. Preencha `clientes/<nome-do-cliente>/empresa.md` com as informações do cliente.
   A IA responde **somente** com o que estiver ali.
4. Rode `npm test` e `npm run build` para conferir. Se o `cliente.json` tiver erro, o agente avisa qual campo
   está errado ao iniciar.
5. Faça commit e push da pasta.

## 3. Configurar o WhatsApp do cliente na Meta

Siga `docs/CONFIGURAR-META.md`, com duas diferenças:

- A conta do WhatsApp Business deve ficar no **Business Manager do cliente**. Peça que ele adicione a sua empresa
  como **parceira** com acesso à conta do WhatsApp, e gere o token do usuário do sistema com acesso ao número dele.
- O **cartão de pagamento** cadastrado na conta do WhatsApp deve ser o do cliente. Assim a Meta cobra as
  mensagens direto dele.

Crie e aprove o template de aviso aos atendentes **na conta do cliente** (passo 6 do guia).

## 4. Criar o serviço do cliente na Railway

Siga `docs/DEPLOY-RAILWAY.md` criando um **serviço novo** no mesmo projeto (New → GitHub Repo → mesmo repositório),
com o próprio Volume em `/app/data`. Nas variáveis, além das da Meta e da Anthropic, coloque:

```env
ARQUIVO_CLIENTE=./clientes/<nome-do-cliente>/cliente.json
ARQUIVO_EMPRESA=./clientes/<nome-do-cliente>/empresa.md
ARQUIVO_DADOS=/app/data/banco.json
ARQUIVO_USO=/app/data/uso.jsonl
# Um por departamento do cliente.json (se não estiverem no próprio arquivo):
ATENDENTE_AGENDAMENTO=55DDDNUMERO
```

Cada serviço tem o próprio Volume, então os dados de um cliente nunca se misturam com os de outro.

## 5. Ligar o webhook e testar

1. Gere o domínio do serviço e cadastre `https://<domínio>/webhook` no app da Meta (passo 5 do guia da Meta).
   Se usar o mesmo app da Meta para vários clientes, inscreva o webhook em cada conta do WhatsApp.
2. Mande "Oi" para o número do cliente e confira: menu com o nome certo, triagem, protocolo com o prefixo certo,
   aviso chegando ao atendente, `/r` e `/fim` funcionando.
3. Mostre ao cliente os comandos do atendente (`/abertos`, `/r`, `/fim`).

## 6. Acompanhar o custo

Cada chamada à IA fica registrada em `data/uso.jsonl`. Para ver o total do mês com o custo estimado em dólar,
abra o terminal do serviço na Railway e rode:

```bash
npm run uso
```

Referência (dez/2026): um atendimento completo custa perto de R$ 1, sendo uns R$ 0,55 de mensagens da Meta
(pagos pelo cliente) e R$ 0,35 a R$ 0,50 de IA com o Claude Opus 5.5.
