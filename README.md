# Telegram Project Agent

Bot de Telegram para responder perguntas sobre repositórios GitHub públicos e privados usando contexto do GitHub e geração de resposta com `OpenAI API` ou `Ollama` local.

## Guia Completo

Se você quer configurar este projeto do zero, com explicação detalhada e passo a passo para uma pessoa leiga, leia:

- [GUIA-PASSO-A-PASSO.md](./GUIA-PASSO-A-PASSO.md)
- [DOCUMENTACAO-TECNICA-SISTEMA.md](./DOCUMENTACAO-TECNICA-SISTEMA.md)

Padrão de linguagem:

- a documentação, os relatórios e os textos de apoio deste projeto devem ser mantidos em PT-BR.

## O que este serviço faz

- Recebe perguntas livres pelo Telegram webhook.
- Resolve sobre qual projeto o usuário esta falando.
- Indexa README, arquivos relevantes, commits recentes e pull requests do GitHub.
- Recupera os trechos mais relevantes com embeddings locais.
- Responde com grounding e citações de origem.
- Reindexa automaticamente quando recebe webhook de `push` ou `pull_request` do GitHub.
- Permite escolher entre `OpenAI` e `Ollama` com variável de ambiente.

## Stack

- `Node.js` + `TypeScript`
- `Fastify` para webhooks e endpoints administrativos
- `OpenAI API` ou `Ollama` para embeddings e resposta final
- `GitHub API` para leitura de repositórios públicos e privados
- Armazenamento local em JSON criptografado dentro de `data/runtime`

## Escolha do provider

O projeto funciona com um único código-base. Você escolhe o provider de IA pelo `.env`.

Recomendacao prática:

- deixe os blocos de `OpenAI` e `Ollama` preenchidos ao mesmo tempo no mesmo `.env`;
- quando quiser trocar de modo, altere apenas `LLM_PROVIDER`;
- depois reinicie o backend.

Exemplo:

```env
LLM_PROVIDER=openai
# LLM_PROVIDER=ollama
```

ou

```env
# LLM_PROVIDER=openai
LLM_PROVIDER=ollama
```

Assim, você não precisa apagar ou reescrever tokens e modelos toda vez que alternar entre API e modelo local.

### Opcao 1: OpenAI

```env
LLM_PROVIDER=openai
OPENAI_API_KEY=sua_chave_openai
OPENAI_MODEL=gpt-5-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
```

### Opcao 2: Ollama local

```env
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_CHAT_MODEL=qwen2.5:7b
OLLAMA_EMBEDDING_MODEL=embeddinggemma
OLLAMA_REQUEST_TIMEOUT_MS=180000
OLLAMA_CONTEXT_LENGTH=8192
OLLAMA_MAX_OUTPUT_TOKENS=1200
```

Observacoes:

- no modo `openai`, você precisa de `OPENAI_API_KEY`;
- no modo `ollama`, você precisa do Ollama rodando localmente e dos modelos baixados;
- os índices ficam separados por provider/modelo de embedding, entao trocar de provider não sobrescreve o índice do outro.

## Setup

1. Copie `.env.example` para `.env` e preencha:
   - `LLM_PROVIDER`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_ALLOWED_CHAT_IDS`
   - `TELEGRAM_SECRET_TOKEN`
   - `ADMIN_API_TOKEN`
   - `ADMIN_ALLOWED_IPS`
   - `GITHUB_TOKEN` ou credenciais de GitHub App
   - `GITHUB_WEBHOOK_SECRET`
   - `GITHUB_ALLOWED_OWNERS` e/ou `GITHUB_ALLOWED_REPOS` se quiser permitir descoberta dinamica de repositorios privados
   - `OPENAI_*` para deixar a opcao OpenAI pronta
   - `OLLAMA_*` para deixar a opcao Ollama pronta
2. Instale dependencias:

```bash
npm install
```

3. Rode em desenvolvimento:

```bash
npm run dev
```

Se estiver usando `ollama`, inicie o Ollama antes de subir o bot e garanta que os modelos escolhidos foram baixados.

Sempre que trocar `LLM_PROVIDER`, reinicie o processo:

```bash
npm run dev
```

## Descoberta Dinâmica de Repositórios

O comportamento atual do bot ficou assim:

- repositórios públicos do GitHub podem ser resolvidos dinamicamente sem cadastro prévio;
- repositórios privados só entram na descoberta dinâmica se o token do GitHub tiver acesso e se o repositório estiver permitido por `GITHUB_ALLOWED_OWNERS` ou `GITHUB_ALLOWED_REPOS`;
- repositórios cadastrados manualmente em `/admin/projects` continuam funcionando normalmente.

Exemplo para liberar todos os privados de um owner:

```env
GITHUB_ALLOWED_OWNERS=seu-usuario-ou-org
```

Exemplo para liberar apenas alguns privados:

```env
GITHUB_ALLOWED_REPOS=seu-usuario-ou-org/repositorio-a,seu-usuario-ou-org/repositorio-b
```

Quando alterar `GITHUB_ALLOWED_OWNERS` ou `GITHUB_ALLOWED_REPOS`, reinicie o backend:

```bash
npm run dev
```

Importante:

- saber o nome de um repositório privado não basta;
- a allowlist não cria permissão no GitHub;
- o token ou GitHub App configurado continua sendo a autoridade real de acesso.

## Modo econômico

Os defaults atuais já estão ajustados para custo baixo:

- `OPENAI_MODEL=gpt-5-mini`
- `OPENAI_EMBEDDING_MODEL=text-embedding-3-small`
- `OPENAI_TEXT_VERBOSITY=low`
- `OPENAI_MAX_OUTPUT_TOKENS=800`
- `ANSWER_TOP_K=6`
- `ANSWER_CONTEXT_CHARS_PER_CHUNK=1200`
- `INDEX_MAX_FILES=120`
- `INDEX_COMMITS_LIMIT=20`
- `INDEX_PRS_LIMIT=12`
- `INDEX_FILE_CHUNK_CHARS=1200`

Se quiser gastar ainda menos, troque para:

```env
OPENAI_MODEL=gpt-5-nano
```

Trade-off: respostas mais baratas, mas pior desempenho em perguntas ambiguas ou que exigem mais inferencia sobre o repositório.

## Modo local com Ollama

Defaults recomendados para setup simples:

```env
LLM_PROVIDER=ollama
OLLAMA_CHAT_MODEL=qwen2.5:7b
OLLAMA_EMBEDDING_MODEL=embeddinggemma
OLLAMA_CONTEXT_LENGTH=8192
OLLAMA_MAX_OUTPUT_TOKENS=1200
OLLAMA_REQUEST_TIMEOUT_MS=180000
```

Exemplo de preparo local:

```bash
ollama pull qwen2.5:7b
ollama pull embeddinggemma
ollama serve
```

Se o bot reclamar que não conseguiu conectar ao Ollama, confira:

- se o `ollama serve` esta rodando;
- se `OLLAMA_BASE_URL` esta correto;
- se os modelos foram baixados com `ollama pull`.

## Cadastrar projetos

O bot trabalha com um registro explícito de projetos. Cadastre cada repositório via endpoint admin:

```bash
curl -X POST http://localhost:3000/admin/projects \
  -H "Content-Type: application/json" \
  -H "x-admin-token: change-me" \
  -d '{
    "key": "billing-api",
    "owner": "acme",
    "repo": "billing-api",
    "aliases": ["billing", "financeiro"],
    "defaultBranch": "main",
    "description": "API de cobranca"
  }'
```

Depois force a primeira indexação:

```bash
curl -X POST http://localhost:3000/admin/projects/billing-api/sync \
  -H "x-admin-token: change-me"
```

Observação:

- cadastro manual é a opção mais previsível para projetos internos importantes;
- descoberta dinâmica é útil para perguntas mais livres, especialmente sobre repositórios públicos.

## Webhooks

- Telegram: `POST /webhooks/telegram`
- GitHub: `POST /webhooks/github`

Para produção:

- Configure `TELEGRAM_SECRET_TOKEN` e valide no webhook do bot.
- Configure `GITHUB_WEBHOOK_SECRET` e assine os eventos do GitHub.
- Restrinja repositorios privados na descoberta dinamica com `GITHUB_ALLOWED_OWNERS` e/ou `GITHUB_ALLOWED_REPOS`.
- Exponha o servidor em HTTPS.

## Seguranca

- O bot so responde para chats listados em `TELEGRAM_ALLOWED_CHAT_IDS`.
- O endpoint admin aceita acesso apenas de IPs em `ADMIN_ALLOWED_IPS`.
- O runtime local grava `projects.json`, indices e uso com criptografia em disco.
- A descoberta dinamica permite repositorios publicos; repositorios privados so entram se estiverem cobertos por `GITHUB_ALLOWED_OWNERS` e/ou `GITHUB_ALLOWED_REPOS`.
- Arquivos sensiveis como `.env`, chaves privadas e credenciais comuns nao entram no indice.

## Como perguntar no grupo

Use um formato explícito quando houver mais de um projeto:

```text
repo: billing-api o que foi entregue recentemente?
repo: portal quais tecnologias esse projeto usa?
repo: checkout onde esta a integracao com stripe?
```

## Endpoints administrativos

- `GET /health`
- `GET /admin/projects`
- `GET /admin/usage`
- `POST /admin/projects`
- `POST /admin/projects/:key/sync`

Todos os endpoints admin exigem `Authorization: Bearer <token>` ou `x-admin-token`.

### Acompanhar gastos

O endpoint `GET /admin/usage` retorna custo estimado em USD com base nos tokens registrados localmente para embeddings e respostas.

Exemplos:

```bash
curl http://localhost:3000/admin/usage \
  -H "x-admin-token: change-me"
```

```bash
curl "http://localhost:3000/admin/usage?repoKey=billing-api&recentLimit=10" \
  -H "x-admin-token: change-me"
```

```bash
curl "http://localhost:3000/admin/usage?provider=openai&recentLimit=10" \
  -H "x-admin-token: change-me"
```

O retorno inclui:

- `lifetime`: total acumulado
- `currentMonth`: total do mes atual
- `last7Days`: janela recente
- `recentEvents`: ultimas chamadas registradas
- `byProvider`: agrupamento por `openai` ou `ollama`

No modo `openai`, os valores sao estimativas locais usando uma tabela de preco fixa no código. A fatura oficial da OpenAI continua sendo a fonte de verdade.

No modo `ollama`, o endpoint continua registrando uso, mas sem custo externo de API.

## Observacoes

- O índice e local. Se você quiser múltiplas instancias, substitua `data/runtime` por storage compartilhado.
- Se o índice estiver desatualizado, o serviço responde com o contexto atual e dispara uma reindexação em background.
- O serviço foi pensado para grupo interno; mantenha `TELEGRAM_ALLOWED_CHAT_IDS` preenchido.
