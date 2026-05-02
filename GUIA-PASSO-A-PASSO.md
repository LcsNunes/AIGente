# Guia Completo Para Criar Seu Próprio Agente de Telegram

Este arquivo explica, em linguagem simples, como outra pessoa pode pegar este código, trocar os dados de acesso e subir o próprio agente.

O objetivo deste guia e fazer com que uma pessoa leiga consiga:

1. Criar as contas e tokens necessários.
2. Configurar o arquivo `.env`.
3. Rodar o projeto localmente.
4. Conectar o bot ao Telegram.
5. Permitir que o bot leia repositórios do GitHub.
6. Testar tudo sem precisar alterar o código-fonte.

## 1. O que este projeto faz

Este projeto cria um bot de Telegram que:

- recebe perguntas em um grupo do Telegram;
- identifica de qual repositório a pergunta esta falando;
- consulta o GitHub para buscar contexto do projeto;
- usa `OpenAI API` ou `Ollama` local para montar a resposta;
- devolve a resposta no grupo com uma estrutura amigavel.

Exemplos de perguntas:

- `quais linguagens foram usadas no repositório meu-projeto?`
- `como funciona o fluxo de dados no projeto X?`
- `sobre este repositório https://github.com/minha-org/meu-repo, o que ele faz?`

## 2. O que você precisa ter antes de começar

Antes de configurar o bot, você precisa de:

- uma conta no GitHub;
- uma conta no Telegram;
- uma conta na OpenAI Platform se for usar `OpenAI`;
- Ollama instalado se for usar `Ollama` local;
- o código deste projeto na sua máquina;
- Node.js 22 ou superior instalado;
- internet funcionando;
- um terminal, de preferencia PowerShell no Windows.

## 3. Visão geral do que você vai fazer

Em alto nivel, o processo e este:

1. Escolher se vai usar `OpenAI` ou `Ollama`.
2. Se usar `OpenAI`, criar uma chave de API.
3. Se usar `OpenAI`, adicionar créditos ou forma de pagamento.
4. Se usar `Ollama`, instalar o Ollama e baixar os modelos.
5. Criar um token do GitHub com permissao de leitura.
6. Criar um bot no Telegram com o `@BotFather`.
7. Criar um grupo no Telegram e adicionar o bot.
8. Descobrir o `chat_id` do grupo.
9. Preencher o arquivo `.env`.
10. Rodar o projeto localmente.
11. Abrir um tunel HTTPS com `ngrok`.
12. Configurar o webhook do Telegram apontando para o seu backend.
13. Fazer o primeiro teste real.

## 4. Instalando o projeto na máquina

Se você recebeu este projeto por Git ou ZIP, primeiro deixe a pasta pronta na máquina.

Se for via Git:

```powershell
git clone <URL_DO_REPOSITORIO>
cd AgenteTelegram
```

Se você recebeu um ZIP:

1. Extraia o ZIP.
2. Abra a pasta do projeto.
3. Abra um terminal dentro dessa pasta.

## 5. Instalando Node.js

Este projeto usa `Node.js >= 22`.

Para verificar se o Node já esta instalado:

```powershell
node -v
npm -v
```

Se aparecer a versão do Node e do npm, você pode seguir.

Se não aparecer:

1. Baixe o Node.js LTS ou a versão 22+ no site oficial.
2. Instale normalmente clicando em `Next`.
3. Feche e abra o terminal novamente.
4. Rode de novo:

```powershell
node -v
npm -v
```

## Escolhendo o provider de IA: OpenAI ou Ollama

Este projeto tem duas opcoes de IA no mesmo código.

Você escolhe qual usar pela variável:

```env
LLM_PROVIDER=
```

Melhor forma de usar no dia a dia:

- deixe os dois blocos, `OpenAI` e `Ollama`, preenchidos no mesmo `.env`;
- altere apenas a linha `LLM_PROVIDER` quando quiser trocar;
- reinicie o backend depois da troca.

Exemplo quando quiser usar OpenAI:

```env
LLM_PROVIDER=openai
# LLM_PROVIDER=ollama
```

Exemplo quando quiser usar Ollama:

```env
# LLM_PROVIDER=openai
LLM_PROVIDER=ollama
```

Assim você não precisa ficar apagando chave da OpenAI, modelo local ou URL do Ollama toda vez.

As duas opcoes sao:

### Opcao A: OpenAI

Use esta opcao se você quer:

- setup mais simples;
- menos dependencia de hardware local;
- melhor consistencia de resposta;
- aceitar custo por uso da API.

Configuração principal:

```env
LLM_PROVIDER=openai
```

### Opcao B: Ollama local

Use esta opcao se você quer:

- rodar com LLM local;
- evitar custo por token da OpenAI;
- usar sua própria máquina como motor de IA.

Configuração principal:

```env
LLM_PROVIDER=ollama
```

Importante:

- se você usar `OpenAI`, pode ignorar a parte do Ollama;
- se você usar `Ollama`, pode ignorar a parte de chave da OpenAI;
- o restante do projeto continua igual: Telegram, GitHub, webhook, grupo e perguntas.

## 6. Criando a conta e a chave da OpenAI

Se você escolheu `LLM_PROVIDER=ollama`, pode pular esta secao inteira.

### 6.1 Entendendo uma confusao comum

Muita gente acha que ter `ChatGPT Plus` já libera o uso da API. Não libera.

ChatGPT e API sao cobrados separadamente. Ou seja:

- `chatgpt.com` e uma plataforma;
- `platform.openai.com` e outra plataforma.

Se você quer usar este bot, precisa da `OpenAI API`, não apenas do ChatGPT Plus.

### 6.2 Criando a conta

1. Entre em `https://platform.openai.com/`
2. Faca login com sua conta OpenAI.
3. Se for a primeira vez, finalize o cadastro da plataforma.

### 6.3 Adicionando billing

Para evitar surpresa na fatura, a melhor opcao para testes e usar credito pre-pago.

Passo a passo:

1. Entre em `https://platform.openai.com/account/billing/overview`
2. Clique para adicionar forma de pagamento.
3. Se quiser testar com risco baixo, compre `US$ 5` em créditos.
4. Se possível, deixe `auto-recharge` desligado no primeiro teste.

### 6.4 Criando a API key

1. Entre em `https://platform.openai.com/api-keys`
2. Clique em `Create new secret key`
3. Dê um nome, por exemplo:
   `telegram-agent-projeto`
4. Copie a chave na hora.

Importante:

- essa chave vai no `.env` como `OPENAI_API_KEY`;
- não compartilhe essa chave;
- se a chave vazar, revogue e gere outra.

### 6.5 Permissoes da chave

Na OpenAI, as chaves podem ter niveis como `All`, `Restricted` e `Read Only`.

Para um primeiro teste:

- usar `All` costuma ser o caminho mais simples;
- para produção, vale considerar `Restricted`.

## Configurando Ollama local

Se você escolheu `LLM_PROVIDER=openai`, pode pular esta secao.

### O que e o Ollama

O Ollama e uma ferramenta que permite rodar modelos localmente na sua máquina ou em um servidor seu.

Para este projeto, ele pode substituir a OpenAI em duas partes:

- modelo principal de resposta;
- modelo de embeddings para busca semântica.

### Passo 1: instalar o Ollama

1. Acesse `https://ollama.com/download`
2. Baixe a versão do seu sistema operacional
3. Instale normalmente

### Passo 2: testar se o Ollama foi instalado

No terminal:

```powershell
ollama --version
```

Se aparecer a versão, esta tudo certo.

### Passo 3: baixar os modelos recomendados

Para um setup simples, este projeto usa por padrão:

- `qwen2.5:7b` para resposta
- `embeddinggemma` para embeddings

Baixe os dois:

```powershell
ollama pull qwen2.5:7b
ollama pull embeddinggemma
```

### Passo 4: iniciar o Ollama

Em muitos casos, o Ollama já sobe automaticamente quando instalado. Se não subir, rode:

```powershell
ollama serve
```

O endpoint local padrão do Ollama e:

```text
http://127.0.0.1:11434
```

### Passo 5: variáveis do Ollama no .env

Use algo assim:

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

- `OLLAMA_BASE_URL` e o endereco local do Ollama;
- `OLLAMA_CHAT_MODEL` e o modelo que responde as perguntas;
- `OLLAMA_EMBEDDING_MODEL` e o modelo usado para gerar embeddings;
- `OLLAMA_REQUEST_TIMEOUT_MS` e o tempo maximo da chamada em milissegundos.
- `OLLAMA_CONTEXT_LENGTH` define quanto contexto o modelo local consegue considerar em uma resposta.
- `OLLAMA_MAX_OUTPUT_TOKENS` define o teto de tamanho da resposta gerada pelo modelo local.

## 7. Criando o token do GitHub

Este projeto precisa consultar:

- dados do repositório;
- README;
- arquivos do repositório;
- commits;
- pull requests.

O caminho mais simples para começar e criar um `Fine-grained personal access token`.

### 7.1 Quando usar token simples e quando usar GitHub App

Para teste e uso pessoal:

- use `GITHUB_TOKEN` com um token fine-grained.

Para produção, time maior ou projeto mais serio:

- o ideal e migrar para `GitHub App`, porque e mais seguro e mais facil de governar.

### 7.2 Criando o token fine-grained

Passo a passo:

1. Entre no GitHub.
2. Clique na sua foto de perfil.
3. Clique em `Settings`.
4. No menu da esquerda, clique em `Developer settings`.
5. Clique em `Personal access tokens`.
6. Clique em `Fine-grained tokens`.
7. Clique em `Generate new token`.

Agora preencha:

- `Token name`:
  `telegram-agent-github`
- `Expiration`:
  escolha um prazo razoavel, por exemplo 30 ou 90 dias
- `Resource owner`:
  escolha a conta ou organizacao dona dos repositórios
- `Repository access`:
  escolha:
  - `Only select repositories` se quiser liberar poucos repositórios;
  - `All repositories` se for uma conta só sua e você souber o que esta fazendo.

### 7.3 Permissoes recomendadas para este projeto

Para este projeto, o mínimo recomendado e:

- `Metadata: Read`
- `Contents: Read`
- `Pull requests: Read`

Essas permissoes cobrem o que o projeto faz hoje:

- ler informações do repo;
- ler README e arquivos;
- ler refs e tree do Git;
- ler pull requests.

### 7.4 Se o repositório estiver em organizacao

Se os repositórios privados estiverem em uma organizacao, pode acontecer uma destas situacoes:

- o token funcionar imediatamente;
- o token ficar `pending` aguardando aprovacao do admin da organizacao;
- a organizacao bloquear esse tipo de token.

Se o bot disser que não conseguiu acessar um repositório privado, esse e um dos primeiros pontos para conferir.

### 7.5 Onde usar esse valor

O valor criado vai no `.env` como:

```env
GITHUB_TOKEN=seu_token_aqui
```

### 7.6 Como funciona para repositórios públicos e privados

O comportamento atual do sistema é este:

- repositórios públicos do GitHub podem ser descobertos dinamicamente sem cadastro prévio;
- repositórios privados só podem ser descobertos dinamicamente se o token do GitHub tiver acesso e se o repositório estiver permitido por `GITHUB_ALLOWED_OWNERS` ou `GITHUB_ALLOWED_REPOS`;
- repositórios cadastrados manualmente por `/admin/projects` continuam funcionando normalmente.

Isso significa, na prática:

- para pesquisar um repositório público, você normalmente não precisa alterar o `.env`;
- para pesquisar um repositório privado por descoberta dinâmica, você precisa liberar esse owner ou esse repositório no `.env` e reiniciar o backend;
- a allowlist não cria permissão no GitHub; ela só diz o que o bot pode tentar consultar.

Exemplo liberando todos os privados de um owner:

```env
GITHUB_ALLOWED_OWNERS=seu-usuario-ou-org
```

Exemplo liberando apenas alguns privados:

```env
GITHUB_ALLOWED_REPOS=seu-usuario-ou-org/repositorio-a,seu-usuario-ou-org/repositorio-b
```

Exemplo importante de segurança:

- se você souber o nome de um repositório privado de outra pessoa, mas o seu `GITHUB_TOKEN` não tiver acesso real, o bot não conseguirá ler esse repositório;
- mesmo que o nome esteja na allowlist, a permissão real do GitHub continua mandando.

## 8. Criando o bot no Telegram

O Telegram usa o `@BotFather` para criar e administrar bots.

### 8.1 Criando o bot

1. Abra o Telegram.
2. Procure por `@BotFather`.
3. Abra a conversa oficial.
4. Envie o comando:

```text
/newbot
```

5. O `@BotFather` vai pedir:
   - o nome do bot;
   - o username do bot.

Exemplo:

- Nome: `Meu Agente de Projetos`
- Username: `meu_agente_projetos_bot`

O username precisa terminar com `bot`.

No final, o Telegram vai te entregar um token parecido com:

```text
123456789:AA...
```

Esse valor vai no `.env` como:

```env
TELEGRAM_BOT_TOKEN=seu_token_aqui
```

### 8.2 Se você perder ou expor o token

Se o token vazar:

1. volte no `@BotFather`
2. use o comando:

```text
/token
```

3. escolha o bot
4. gere um novo token

Depois atualize o `.env`.

### 8.3 Privacy mode

Por padrão, bots em grupos rodam com `Privacy Mode`.

Isso significa que, em grupos, eles normalmente só recebem:

- comandos;
- mensagens que citam explicitamente o bot;
- respostas a mensagens do bot.

Se você quer que o grupo converse com o bot de forma mais natural, faca isto:

1. no `@BotFather`, envie:

```text
/setprivacy
```

2. escolha o seu bot
3. escolha `Disable`

Observacao importante:

- o Telegram informa que bots entram em privacy mode por padrão;
- quando privacy mode muda, pode ser necessário remover e adicionar o bot de novo ao grupo para o comportamento refletir corretamente.

## 9. Criando o grupo do Telegram

1. Crie um grupo normal no Telegram.
2. Adicione o bot ao grupo.
3. Se quiser, adicione seus colegas.

Se o bot for responder apenas dentro desse grupo, depois você vai restringir isso com `TELEGRAM_ALLOWED_CHAT_IDS`.

## 10. Descobrindo o chat_id do grupo

Este e um passo que costuma confundir bastante.

O `chat_id` e o identificador numerico do grupo. Em supergrupos ele normalmente comeca com `-100`.

### 10.1 Método para descobrir o chat_id

Se o webhook ainda não estiver configurado, faca assim:

1. Mande uma mensagem nova no grupo.
2. Abra no navegador:

```text
https://api.telegram.org/botSEU_TELEGRAM_BOT_TOKEN/getUpdates
```

3. Procure por algo como:

```json
"chat": {
  "id": -1001234567890,
  "title": "Nome do Grupo"
}
```

Esse numero e o `chat_id`.

### 10.2 Se `getUpdates` vier vazio

Os motivos mais comuns sao:

- você não mandou mensagem nova depois de testar;
- o bot não foi adicionado corretamente ao grupo;
- o privacy mode ainda esta ligado;
- um webhook já esta ativo.

### 10.3 Se o webhook já estiver ativo

O Telegram informa que `getUpdates` não funciona enquanto houver webhook configurado.

Nesse caso:

1. apague o webhook:

```text
https://api.telegram.org/botSEU_TELEGRAM_BOT_TOKEN/deleteWebhook
```

2. mande uma mensagem nova no grupo
3. rode `getUpdates`
4. pegue o `chat.id`
5. depois recrie o webhook

### 10.4 Onde usar esse valor

No `.env`, preencha assim:

```env
TELEGRAM_ALLOWED_CHAT_IDS=-1001234567890
```

Se quiser liberar mais de um grupo:

```env
TELEGRAM_ALLOWED_CHAT_IDS=-1001234567890,-1009999999999
```

## 11. Segredos que você mesmo cria

Nem tudo vem pronto de um serviço externo.

Alguns valores você mesmo inventa:

### 11.1 ADMIN_API_TOKEN

Esse token protege os endpoints administrativos do backend.

Exemplo:

```env
ADMIN_API_TOKEN=minha-senha-interna-super-forte
```

### 11.2 TELEGRAM_SECRET_TOKEN

Esse valor protege o webhook do Telegram.

Você pode inventar algo assim:

```env
TELEGRAM_SECRET_TOKEN=meu-telegram-webhook-secret
```

### 11.3 GITHUB_WEBHOOK_SECRET

Esse valor protege o webhook do GitHub.

Exemplo:

```env
GITHUB_WEBHOOK_SECRET=meu-github-webhook-secret
```

## 12. Montando o arquivo .env

Na raiz do projeto, copie o exemplo:

```powershell
Copy-Item .env.example .env
```

Depois edite o `.env`.

Importante:

- você pode deixar o bloco da OpenAI e o bloco do Ollama preenchidos ao mesmo tempo;
- o sistema só vai usar o provider apontado por `LLM_PROVIDER`;
- quando trocar o provider, reinicie o backend.

### 12.1 Exemplo comentado

```env
HOST=0.0.0.0
PORT=3000

ADMIN_API_TOKEN=escolha-um-token-forte
ADMIN_ALLOWED_IPS=127.0.0.1,::1,::ffff:127.0.0.1
ADMIN_RATE_LIMIT_WINDOW_MS=60000
ADMIN_RATE_LIMIT_MAX_REQUESTS=20

TELEGRAM_BOT_TOKEN=token_gerado_pelo_botfather
TELEGRAM_ALLOWED_CHAT_IDS=-1001234567890
TELEGRAM_SECRET_TOKEN=segredo_do_webhook_telegram
TELEGRAM_RATE_LIMIT_WINDOW_MS=60000
TELEGRAM_RATE_LIMIT_MAX_REQUESTS=12

LLM_PROVIDER=openai
# LLM_PROVIDER=ollama

OPENAI_API_KEY=chave_da_openai
OPENAI_MODEL=gpt-5-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
OPENAI_REASONING_EFFORT=low
OPENAI_TEXT_VERBOSITY=low
OPENAI_MAX_OUTPUT_TOKENS=800

OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_CHAT_MODEL=qwen2.5:7b
OLLAMA_EMBEDDING_MODEL=embeddinggemma
OLLAMA_REQUEST_TIMEOUT_MS=180000
OLLAMA_CONTEXT_LENGTH=8192
OLLAMA_MAX_OUTPUT_TOKENS=1200

GITHUB_TOKEN=token_do_github
GITHUB_ALLOWED_OWNERS=seu-usuario-ou-org
# GITHUB_ALLOWED_REPOS=seu-usuario-ou-org/repositorio-especifico
GITHUB_WEBHOOK_SECRET=segredo_do_webhook_github

INDEX_STORAGE_DIR=./data/runtime
STORAGE_ENCRYPTION_KEY=opcional-mas-recomendado
INDEX_MAX_FILES=120
INDEX_MAX_FILE_BYTES=20000
INDEX_COMMITS_LIMIT=20
INDEX_PRS_LIMIT=12
INDEX_FILE_CHUNK_CHARS=1200
ANSWER_TOP_K=6
ANSWER_CONTEXT_CHARS_PER_CHUNK=1200
INDEX_STALE_HOURS=12
```

### 12.2 O que cada grupo faz

#### Rede

- `HOST` e `PORT`: onde o servidor sobe localmente.

#### Admin

- `ADMIN_API_TOKEN`: protege rotas como `/admin/usage`.
- `ADMIN_ALLOWED_IPS`: limita quais IPs podem usar as rotas admin.
- `ADMIN_RATE_LIMIT_*`: reduz abuso nas rotas administrativas.

#### Telegram

- `TELEGRAM_BOT_TOKEN`: token do bot.
- `TELEGRAM_ALLOWED_CHAT_IDS`: grupos autorizados.
- `TELEGRAM_SECRET_TOKEN`: segredo validado no webhook.
- `TELEGRAM_RATE_LIMIT_*`: limita spam e gasto.

#### OpenAI

- `LLM_PROVIDER=openai`
- `OPENAI_API_KEY`: chave da API.
- `OPENAI_MODEL`: modelo principal.
- `OPENAI_EMBEDDING_MODEL`: modelo de embeddings.

#### Ollama

- `LLM_PROVIDER=ollama`
- `OLLAMA_BASE_URL`: endereco do Ollama local.
- `OLLAMA_CHAT_MODEL`: modelo principal de resposta.
- `OLLAMA_EMBEDDING_MODEL`: modelo de embeddings.
- `OLLAMA_REQUEST_TIMEOUT_MS`: timeout das chamadas locais.

#### GitHub

- `GITHUB_TOKEN`: token de leitura do GitHub.
- `GITHUB_ALLOWED_OWNERS`: owners/organizações cujos repositórios privados podem entrar na descoberta dinâmica.
- `GITHUB_ALLOWED_REPOS`: repositórios privados específicos que podem entrar na descoberta dinâmica.
- `GITHUB_WEBHOOK_SECRET`: segredo do webhook do GitHub.

Leitura prática:

- público: o bot pode descobrir dinamicamente sem você mexer nisso;
- privado: você precisa permitir por owner ou por repositório e depois reiniciar o backend.

#### Indexacao e resposta

Esses valores controlam custo, volume de contexto e frequencia de reindexação.

## 13. Instalando dependencias

Na pasta do projeto:

```powershell
npm.cmd install
```

## 14. Rodando o backend localmente

Para desenvolvimento:

```powershell
npm.cmd run dev
```

Se tudo estiver certo, o servidor sobe na porta `3000`.

Se você estiver usando `Ollama`, confirme antes que o Ollama esta rodando e que os modelos foram baixados.

Se você trocar:

- de `openai` para `ollama`, ou
- de `ollama` para `openai`

você precisa reiniciar o backend para a troca entrar em vigor.

Você pode testar com:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Resposta esperada:

```json
{"ok":true}
```

## 15. Abrindo um tunel HTTPS com ngrok

O Telegram exige um endpoint público em HTTPS para o webhook.

Se você esta rodando o projeto na sua máquina, o jeito mais simples de testar e usar `ngrok`.

### 15.1 Abrindo o tunel

Com o backend rodando em um terminal, abra outro terminal e rode:

```powershell
ngrok http 3000
```

O ngrok vai mostrar algo assim:

```text
Forwarding https://abc123.ngrok-free.app -> http://localhost:3000
```

Guarde a URL `https`.

### 15.2 Observacao importante

Se você fechar o `ngrok`, a URL normalmente muda quando abrir de novo.

Isso significa que você tera que reconfigurar o webhook do Telegram se a URL mudar.

## 16. Configurando o webhook do Telegram

Agora você vai ligar o Telegram ao seu backend.

### 16.1 URL final

Se a URL do ngrok for:

```text
https://abc123.ngrok-free.app
```

o webhook do seu projeto sera:

```text
https://abc123.ngrok-free.app/webhooks/telegram
```

### 16.2 Comando para registrar o webhook

Abra um novo terminal PowerShell na pasta do projeto e rode:

```powershell
Set-Location "C:\CAMINHO\DA\PASTA\DO\PROJETO"

Get-Content .env | ForEach-Object {
  if ($_ -match '^(.*?)=(.*)$') {
    [System.Environment]::SetEnvironmentVariable($matches[1], $matches[2])
  }
}

$botToken = $env:TELEGRAM_BOT_TOKEN
$secret = $env:TELEGRAM_SECRET_TOKEN
$url = "https://SUA_URL_NGROK/webhooks/telegram"

Invoke-RestMethod `
  -Method Post `
  -Uri "https://api.telegram.org/bot$botToken/setWebhook" `
  -ContentType "application/json" `
  -Body (@{
    url = $url
    secret_token = $secret
  } | ConvertTo-Json)
```

Troque apenas:

- `C:\CAMINHO\DA\PASTA\DO\PROJETO`
- `https://SUA_URL_NGROK/webhooks/telegram`

### 16.3 Como conferir se deu certo

No mesmo terminal:

```powershell
Invoke-RestMethod `
  -Uri "https://api.telegram.org/bot$botToken/getWebhookInfo"
```

Se estiver certo, a resposta vai mostrar a URL configurada.

## 17. Testando o bot no grupo

Depois do webhook configurado:

1. deixe o backend aberto;
2. deixe o ngrok aberto;
3. abra o grupo do Telegram;
4. mande uma pergunta nova.

Exemplos:

```text
quais linguagens foram utilizadas no repositorio meu-projeto?
```

```text
como funciona o fluxo de dados no projeto meu-projeto?
```

```text
sobre este repositorio https://github.com/minha-org/meu-repo, o que ele faz?
```

## 18. Como este bot encontra o repositório

Hoje o projeto aceita várias formas de referencia:

- pelo nome do repositório;
- por `owner/repo`;
- por URL do GitHub;
- por frases mais naturais.

Exemplos:

- `repo: minha-org/meu-repo o que foi feito recentemente?`
- `quais tecnologias o repositório meu-repo usa?`
- `sobre o projeto https://github.com/minha-org/meu-repo me explique o fluxo`

Regra atual de descoberta:

- se o repositório for público, o bot pode resolver dinamicamente sem cadastro prévio;
- se o repositório for privado, ele precisa estar coberto por `GITHUB_ALLOWED_OWNERS` ou `GITHUB_ALLOWED_REPOS`.

Se o repositório for privado:

- o `GITHUB_TOKEN` precisa ter acesso a ele;
- se estiver em organizacao, pode depender de aprovacao do admin.
- se você acabou de alterar `GITHUB_ALLOWED_OWNERS` ou `GITHUB_ALLOWED_REPOS`, reinicie o backend.

## 19. Webhook do GitHub para reindexação automática

Esse passo e opcional, mas recomendado.

Sem esse webhook, o bot ainda funciona, mas o índice pode ficar desatualizado por mais tempo.

### 19.1 Onde configurar

Para cada repositório relevante:

1. abra o repositório no GitHub;
2. clique em `Settings`;
3. clique em `Webhooks`;
4. clique em `Add webhook`.

### 19.2 Valores recomendados

- `Payload URL`:
  `https://SUA_URL_NGROK/webhooks/github`
- `Content type`:
  `application/json`
- `Secret`:
  o mesmo valor de `GITHUB_WEBHOOK_SECRET`
- eventos:
  - `push`
  - `pull_request`

### 19.3 Observacao importante

Se a URL do ngrok mudar, você tambem precisa atualizar esse webhook.

## 20. Endpoints administrativos uteis

O projeto possui alguns endpoints internos.

### 20.1 Ver saude do sistema

```powershell
Invoke-RestMethod http://localhost:3000/health
```

### 20.2 Ver repositórios registrados em cache

```powershell
Invoke-RestMethod `
  -Uri http://localhost:3000/admin/projects `
  -Headers @{ "x-admin-token" = "SEU_ADMIN_API_TOKEN" }
```

### 20.3 Ver uso estimado da OpenAI

No modo `OpenAI`, este endpoint mostra estimativa de custo de API.

No modo `Ollama`, ele continua mostrando uso local registrado, mas sem custo externo de API.

```powershell
Invoke-RestMethod `
  -Uri http://localhost:3000/admin/usage `
  -Headers @{ "x-admin-token" = "SEU_ADMIN_API_TOKEN" }
```

Para filtrar por provider:

```powershell
Invoke-RestMethod `
  -Uri "http://localhost:3000/admin/usage?provider=ollama" `
  -Headers @{ "x-admin-token" = "SEU_ADMIN_API_TOKEN" }
```

## 21. Problemas mais comuns e como resolver

### 21.1 O bot responde "Não consegui acessar ou identificar o repositório citado"

Possíveis causas:

- o repo e privado e o token do GitHub não tem acesso;
- o repo esta em organizacao e o token esta pendente de aprovacao;
- o repo e privado, mas não esta coberto por `GITHUB_ALLOWED_OWNERS` ou `GITHUB_ALLOWED_REPOS`;
- o nome do repo foi citado errado;
- o link do GitHub esta errado.

### 21.2 O bot responde "Este grupo não esta autorizado"

Possíveis causas:

- `TELEGRAM_ALLOWED_CHAT_IDS` esta vazio ou errado;
- você pegou o `chat_id` de outro grupo;
- o grupo foi convertido e o `chat_id` mudou.

### 21.3 O bot não responde nada

Confira nesta ordem:

1. o `npm run dev` ainda esta aberto?
2. o `ngrok` ainda esta aberto?
3. o webhook esta configurado corretamente?
4. o grupo esta autorizado no `.env`?
5. o bot ainda esta no grupo?

### 21.4 O getUpdates vem vazio

Normalmente e porque:

- o webhook ainda esta ativo;
- nenhuma mensagem nova foi enviada depois;
- privacy mode ainda esta ligado;
- o bot não recebeu a mensagem.

### 21.5 O bot fala sobre outro repositório por engano

Isso normalmente acontece quando:

- a pergunta não deixou claro o repo;
- existe mais de um repo parecido;
- a URL ou nome foi digitado errado.

Melhor formato para evitar ambiguidade:

```text
repo: owner/nome-do-repo sua pergunta
```

ou

```text
https://github.com/owner/nome-do-repo
```

### 21.6 O custo da OpenAI subiu mais do que eu esperava

Faca isto:

- use credito pre-pago;
- mantenha `OPENAI_MODEL=gpt-5-mini`;
- acompanhe `GET /admin/usage`;
- não deixe o grupo aberto para pessoas demais;
- ajuste o rate limit do Telegram.

### 21.7 O bot diz que não conseguiu conectar ao Ollama local

Confira:

- se o `ollama serve` esta rodando;
- se o `OLLAMA_BASE_URL` esta correto;
- se a porta `11434` esta acessivel;
- se você escolheu `LLM_PROVIDER=ollama`.

### 21.8 O bot diz que o modelo Ollama não esta disponivel

Isso normalmente significa que o modelo ainda não foi baixado.

Exemplo:

```powershell
ollama pull qwen2.5:7b
ollama pull embeddinggemma
```

## 22. Checklist final de segurança

Antes de colocar em uso real, confirme:

- `.env` não foi commitado no Git;
- tokens não foram enviados em print, chat ou email;
- `ADMIN_API_TOKEN` e forte;
- `ADMIN_ALLOWED_IPS` esta restrito aos IPs corretos;
- `TELEGRAM_SECRET_TOKEN` e forte;
- `GITHUB_WEBHOOK_SECRET` e forte;
- `TELEGRAM_ALLOWED_CHAT_IDS` esta preenchido;
- `GITHUB_ALLOWED_OWNERS` e/ou `GITHUB_ALLOWED_REPOS` limitam a descoberta dinamica de repositorios privados quando isso for necessario;
- `STORAGE_ENCRYPTION_KEY` foi definido ou voce aceitou usar a criptografia derivada do admin token;
- o bot esta apenas nos grupos corretos;
- se um token vazar, você sabe como revogar e gerar outro.

## 23. Recomendacao para produção

Para primeiro teste:

- `GITHUB_TOKEN` fine-grained e suficiente.
- `OpenAI` costuma ser mais simples para primeira validação.
- `Ollama` e melhor se você quer demonstrar uma opcao 100% local.

Para produção:

- prefira `GitHub App` no lugar de token pessoal;
- hospede o backend em um servidor HTTPS fixo;
- evite depender de URL temporaria do ngrok;
- mantenha logs e rotacao de segredos.

## 24. Fontes oficiais consultadas

OpenAI

- API key: https://help.openai.com/en/articles/4936850-how-to-create-and-use-an-api-key
- API key permissions: https://help.openai.com/en/articles/8867743
- Prepaid billing: https://help.openai.com/en/articles/8264644-what-is-prepaid-billin
- ChatGPT vs API billing: https://help.openai.com/en/articles/8156019-i-want-to-move-my-chatgpt-subscription-to-the-api
- Billing separation: https://help.openai.com/es-es/articles/9039756-billing-settings-in-chatgpt-vs-platform
- API invoice and receipts: https://help.openai.com/en/articles/6640792
- ChatGPT Plus does not include API usage: https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus

GitHub

- Managing personal access tokens: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- Permissions for fine-grained tokens: https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens
- GitHub App guidance: https://docs.github.com/apps/creating-github-apps/about-creating-github-apps/deciding-when-to-build-a-github-app
- Registering a GitHub App: https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app

Telegram

- Bot creation and BotFather features: https://core.telegram.org/bots/features
- Bot introduction: https://core.telegram.org/bots
- Bot API webhook docs: https://core.telegram.org/bots/api
- Bot FAQ: https://core.telegram.org/bots/faq

Ollama

- OpenAI compatibility: https://docs.ollama.com/api/openai-compatibility
- Embeddings: https://docs.ollama.com/capabilities/embeddings
- Structured outputs: https://docs.ollama.com/capabilities/structured-outputs
- Chat API: https://docs.ollama.com/api/chat
- Usage metrics: https://docs.ollama.com/api/usage
