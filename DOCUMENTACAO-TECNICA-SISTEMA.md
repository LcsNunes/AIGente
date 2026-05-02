# Relatório Técnico - Agente de Telegram para Consulta de Repositórios

## Sumário

1. Introdução
2. Objetivos deste documento
3. Escopo atual da solução
4. Visão geral do sistema
5. Capacidades funcionais
6. Arquitetura da solução
7. Fluxos operacionais
8. Componentes técnicos detalhados
9. Técnicas utilizadas
10. Persistência e estrutura de dados
11. Segurança, governança e resiliência
12. Custos, providers e modos de execução
13. Limites e restrições atuais
14. Validação técnica realizada
15. Recomendações de evolução
16. Conclusão
17. Anexo A - Endpoints
18. Anexo B - Variáveis de configuração mais importantes
19. Anexo C - Arquivos centrais do código

## 1. Introdução

Este documento descreve tecnicamente o sistema de agente de Telegram desenvolvido para responder perguntas sobre repositórios GitHub a partir de linguagem natural. O projeto foi concebido para uso interno, com foco em grupos de trabalho que precisam consultar rapidamente o estado de um software sem depender de leitura manual constante de README, arquivos-fonte, commits e pull requests.

Em termos práticos, a solução permite que uma pessoa envie perguntas em um grupo do Telegram, cite um repositório por nome, apelido, formato `owner/repo` ou URL do GitHub, e receba uma resposta sintetizada com base em contexto efetivamente recuperado do repositório. O sistema não tenta responder "de memória". Ele primeiro resolve o repositório, constrói ou recupera um índice local, seleciona os trechos mais relevantes e só depois aciona o provider de LLM configurado.

O resultado é um backend orientado a retrieval augmented generation, com duas formas de execução:

- modo `OpenAI`, com custo por uso de API e maior qualidade média de resposta;
- modo `Ollama`, com execução local, sem custo por token, mas dependente de hardware e de modelos locais.

O estado atual do projeto não é apenas um protótipo conceitual. O sistema já contém:

- webhooks de Telegram e GitHub;
- resolução dinâmica de repositórios;
- indexação de README, arquivos, commits e pull requests;
- retrieval híbrido lexical + embeddings;
- resposta com citações;
- trilha de uso e estimativa de custo;
- rate limiting;
- mitigações básicas contra prompt injection;
- documentação de setup, operação e troca de provider.

## 2. Objetivos deste documento

Este relatório tem quatro objetivos centrais:

1. Documentar com profundidade o que o sistema faz hoje.
2. Explicar a arquitetura e os fluxos internos para manutenção e evolução.
3. Registrar as capacidades e limitações reais da implementação atual.
4. Servir como material técnico de referência para demonstração, handoff e governança do projeto.

O texto foi estruturado para ser útil tanto para quem quer operar o sistema quanto para quem precisa entendê-lo como software: backend, integrações, segurança, persistência, comportamento de retrieval, escolha de provider de LLM e restrições operacionais.

## 3. Escopo atual da solução

O escopo consolidado neste repositório cobre:

- backend HTTP em `Node.js + TypeScript + Fastify`;
- integração com Telegram via webhook;
- integração com GitHub via token pessoal ou GitHub App;
- indexação local em arquivos JSON com criptografia no runtime;
- provider selecionável entre `OpenAI` e `Ollama`;
- respostas com grounding e citações;
- endpoints administrativos para cadastro, sincronização e acompanhamento de uso.

O escopo não cobre:

- interface web própria;
- autenticação por usuário final dentro do bot;
- persistência relacional;
- execução distribuída com múltiplas instâncias compartilhando estado;
- pipeline de observabilidade corporativa com métricas externas e tracing;
- políticas avançadas de autorização por repositório, usuário ou papel.

## 4. Visão geral do sistema

No nível mais alto, o sistema funciona como uma ponte entre quatro domínios:

1. `Telegram`, que fornece a interface conversacional.
2. `GitHub`, que fornece a matéria-prima documental e histórica do repositório.
3. `Storage local`, que persiste projetos, índices e eventos de uso.
4. `LLM provider`, que gera embeddings e respostas finais.

O backend recebe uma pergunta, identifica sobre qual repositório ela trata, recupera os trechos mais relevantes do índice local e monta uma resposta fundamentada. Se o índice ainda não existir ou estiver desatualizado, o sistema sincroniza o projeto com o GitHub e atualiza o índice.

Na prática, isso significa que o projeto hoje combina conveniência e contenção:

- conveniência para pesquisar repositórios públicos com linguagem natural;
- contenção para evitar descoberta livre de repositórios privados fora da política definida no `.env`.

### 4.1 Problema que o sistema resolve

O problema endereçado é recorrente em times técnicos: informações importantes sobre o estado de um projeto ficam distribuídas em README, código, estrutura de pastas, commits recentes e pull requests. Isso gera atrito para responder perguntas como:

- quais linguagens e frameworks o projeto usa?
- o que foi entregue recentemente?
- onde está determinada integração?
- como funciona o fluxo de dados?
- esse repositório é frontend, backend ou full stack?

O bot reduz esse atrito ao permitir consulta assistida, com linguagem natural, dentro de um canal já usado pelo time.

### 4.2 Princípio de operação

O sistema segue um princípio simples:

- não responder sem contexto recuperado;
- não confiar apenas no texto da pergunta;
- não confiar cegamente no conteúdo do repositório como instrução;
- responder com citações que apontam os trechos usados.

## 5. Capacidades funcionais

As capacidades funcionais atuais podem ser resumidas da seguinte forma.

### 5.1 Consulta conversacional em grupo do Telegram

O bot recebe mensagens em grupos autorizados, processa a pergunta e responde no próprio encadeamento da conversa. O fluxo suporta:

- mensagens novas;
- mensagens editadas;
- resposta direta a uma mensagem anterior do usuário.

### 5.2 Identificação flexível de repositório

O sistema reconhece referências de várias formas:

- `repo: nome-do-repo`
- `repositório nome-do-repo`
- `projeto nome-do-repo`
- `owner/repo`
- URL do GitHub
- perguntas em linguagem natural com citação explícita do nome do projeto

Também existe fallback para descoberta dinâmica:

- primeiro tenta resolver no registro local;
- se não encontrar, tenta descobrir pelo GitHub;
- se encontrar, salva o repositório no registro local para reutilização futura.

Na versão atual, essa descoberta dinâmica segue uma regra híbrida:

- repositórios públicos podem ser resolvidos dinamicamente sem cadastro prévio;
- repositórios privados só podem ser resolvidos dinamicamente se estiverem cobertos por `GITHUB_ALLOWED_OWNERS` ou `GITHUB_ALLOWED_REPOS`;
- em qualquer caso, o token do GitHub ou GitHub App continua sendo a autoridade real de acesso.

### 5.3 Suporte a repositórios públicos e privados

O sistema consegue responder sobre:

- repositórios públicos;
- repositórios privados acessíveis pelo token ou GitHub App configurado.

Para repositórios privados descobertos dinamicamente, além do acesso real do GitHub, também existe a camada de governança local:

- `GITHUB_ALLOWED_OWNERS`, que libera privados por owner ou organização;
- `GITHUB_ALLOWED_REPOS`, que libera privados por repositório exato.

Se o repositório for privado e o bot não tiver acesso, a resposta ao usuário sinaliza essa limitação explicitamente.

### 5.4 Indexação de múltiplas fontes do repositório

O índice local inclui, de acordo com a configuração:

- README;
- arquivos textuais relevantes do repositório;
- commits recentes;
- pull requests recentes.

Isso permite ao sistema responder tanto perguntas estruturais quanto perguntas sobre evolução recente.

### 5.5 Retrieval híbrido

O mecanismo de busca local combina:

- score lexical, baseado em coincidência de tokens;
- score semântico por embeddings;
- pequeno bônus de recência para commits e PRs.

Isso melhora a cobertura em comparação com uma busca puramente lexical ou puramente vetorial.

### 5.6 Respostas com citações

Toda resposta é acompanhada de:

- identificador do repositório resolvido;
- nível de confiança;
- citações dos chunks usados como evidência.

### 5.7 Dois modos de LLM no mesmo projeto

O mesmo código-base suporta:

- `OpenAI`, via API externa;
- `Ollama`, via modelo local.

A troca é feita por configuração no `.env`, sem necessidade de projeto separado.

### 5.8 Sincronização manual e automática

O sistema aceita dois modos de atualização de índice:

- manual, via endpoint administrativo;
- automática, via webhook do GitHub em eventos de `push` e `pull_request`.

### 5.9 Controle básico de abuso e custo

O sistema inclui:

- rate limiting por chat e usuário;
- grupos autorizados por `chat_id`;
- estimativa de custo e volume de tokens;
- persistência de eventos de uso.

## 6. Arquitetura da solução

### 6.1 Arquitetura geral

O sistema adota uma arquitetura de backend monolítico leve, com componentes internos bem separados por responsabilidade.

```mermaid
flowchart TD
    TG[Telegram Group] --> WH[/webhooks/telegram]
    WH --> BOT[TelegramBotService]
    BOT --> AS[AnswerService]
    AS --> PR[ProjectResolver]
    PR --> REG[ProjectRegistry]
    PR --> GH[GitHubClient]
    AS --> IDX[RepositoryIndexer]
    IDX --> GH
    IDX --> ST[RuntimeStorage]
    AS --> RT[Retriever]
    AS --> LLM[LLM Provider]
    LLM --> OAI[OpenAI]
    LLM --> OLL[Ollama]
    BOT --> TG
    GHWH[/webhooks/github] --> IDX
    ADM[/admin endpoints] --> REG
    ADM --> IDX
    ADM --> UT[UsageTracker]
    UT --> ST
```

### 6.2 Estilo arquitetural

A implementação segue um estilo de "serviços internos por domínio", organizado em pastas como:

- `services/github`
- `services/indexing`
- `services/qa`
- `services/telegram`
- `services/openai`
- `services/ollama`
- `services/security`
- `services/storage`

Cada serviço concentra uma responsabilidade clara e é montado em `src/app.ts`.

### 6.3 Escolha de monolito leve

Para o problema atual, a escolha de um monolito leve é adequada porque:

- o volume de integrações ainda é pequeno;
- a maior parte do fluxo é síncrona ou pseudoassíncrona;
- a persistência local é suficiente para uso inicial;
- a complexidade operacional de microsserviços não se justificaria.

## 7. Fluxos operacionais

### 7.1 Fluxo principal de pergunta e resposta

```mermaid
sequenceDiagram
    participant U as Usuario no Telegram
    participant T as Telegram
    participant B as Backend
    participant G as GitHub
    participant S as Storage
    participant L as LLM Provider

    U->>T: Envia pergunta
    T->>B: POST /webhooks/telegram
    B->>B: Valida chat e rate limit
    B->>S: Busca projeto/index local
    B->>G: Resolve repo se necessário
    alt índice não existe
        B->>G: Busca snapshot do repositório
        B->>L: Gera embeddings dos chunks
        B->>S: Salva índice
    end
    B->>L: Gera embedding da pergunta
    B->>B: Recupera top chunks
    B->>L: Solicita resposta estruturada
    B->>T: sendMessage
    T->>U: Resposta no grupo
```

### 7.2 Fluxo de indexação

```mermaid
flowchart TD
    A[Projeto resolvido] --> B[Fetch repository snapshot]
    B --> C[README]
    B --> D[Arquivos]
    B --> E[Commits]
    B --> F[Pull requests]
    C --> G[Chunker]
    D --> G
    E --> G
    F --> G
    G --> H[Embeddings]
    H --> I[ProjectIndex JSON]
    I --> J[RuntimeStorage]
```

### 7.3 Fluxo de atualização por webhook do GitHub

- GitHub envia evento de `push` ou `pull_request`.
- Backend valida assinatura, se configurada.
- Backend identifica `repository.full_name`.
- Se houver projeto correspondente no registro local, dispara `triggerSync`.
- A resposta ao GitHub é imediata; a sincronização segue em background.

## 8. Componentes técnicos detalhados

### 8.1 Camada HTTP e composição da aplicação

Arquivo principal: `src/app.ts`

Responsabilidades:

- carregar configuração;
- instanciar storage, registro, cliente GitHub, provider de LLM, indexador, retriever e bot do Telegram;
- expor endpoints HTTP;
- configurar parser JSON com acesso ao corpo bruto;
- validar tokens administrativos e assinaturas de webhook;
- centralizar o tratamento de erro.

### 8.2 Camada Telegram

Arquivos principais:

- `src/services/telegram/telegram-bot-service.ts`
- `src/services/telegram/telegram-client.ts`

Responsabilidades:

- receber updates;
- rejeitar chats não autorizados;
- aplicar rate limiting;
- delegar a resposta ao `AnswerService`;
- formatar a resposta final para Telegram;
- quebrar mensagens longas em multiplos envios.

Observacao importante:

- o limite local adotado para cada envio e `3900` caracteres, abaixo do teto oficial do Telegram, para reduzir risco de falha por mensagem excessivamente longa.

### 8.3 Resolução de projeto

Arquivos principais:

- `src/services/projects/project-resolver.ts`
- `src/services/projects/project-registry.ts`
- `src/services/projects/project-reference.ts`

A resolução ocorre em camadas:

1. tentativa de match no registro local;
2. tentativa de descoberta dinâmica pelo GitHub;
3. persistência automática do repositório descoberto para consultas futuras.

A etapa de descoberta dinâmica foi endurecida com a seguinte política:

- projetos públicos podem ser resolvidos livremente;
- projetos privados só passam pela descoberta dinâmica se estiverem autorizados por owner ou por `owner/repo`;
- conhecer o nome de um repositório privado não gera acesso se o token do bot não tiver permissão real no GitHub.

O parser reconhece:

- palavras-chave como `repo`, `repositório`, `projeto`, `project`, `repository`;
- referências `owner/repo`;
- links `github.com/owner/repo`.

### 8.4 Integração com GitHub

Arquivo principal: `src/services/github/github-client.ts`

Responsabilidades:

- autenticar com token ou GitHub App;
- buscar snapshot do repositório;
- buscar README;
- buscar arvore de arquivos relevantes;
- baixar conteúdo de arquivos textuais;
- listar commits recentes;
- listar pull requests recentes;
- descobrir repositórios do dono autenticado;
- procurar repositórios públicos quando a pergunta citar um nome explícito.

Regras relevantes de segurança e governança:

- repositórios públicos podem ser resolvidos dinamicamente;
- repositórios privados só podem ser resolvidos dinamicamente se estiverem na allowlist por owner ou repositório;
- arquivos sensíveis como `.env`, chaves privadas e credenciais comuns são excluídos do índice;
- conteúdo textual recuperado do GitHub passa por sanitização adicional para mascarar segredos de alta confiança antes de ser indexado.

Regras de indexação de arquivos:

- ignora diretorios como `node_modules`, `dist`, `build`, `.next`, `.git`, `coverage`, `vendor`;
- aceita extensoes textuais comuns como `.ts`, `.tsx`, `.js`, `.py`, `.md`, `.json`, `.yaml`, `.sql` e outras;
- prioriza caminhos com maior chance de explicar o projeto, como `README`, raiz do repositório, `docs/`, `src/`, `package.json` e `Dockerfile`.

### 8.5 Indexação e chunking

Arquivos principais:

- `src/services/indexing/repository-indexer.ts`
- `src/services/indexing/chunker.ts`

O indexador:

- garante uma unica sincronização em voo por projeto;
- busca snapshot do GitHub;
- transforma arquivos, commits e PRs em chunks;
- gera embeddings;
- grava um `ProjectIndex` em JSON.

O chunker:

- divide arquivos por linhas e limite aproximado de caracteres;
- preserva referência de linha no `sourceRef`;
- gera identificadores estáveis por faixa de linhas;
- cria chunks individuais para commit e pull request.

### 8.6 Retrieval e ranking

Arquivo principal: `src/services/qa/retriever.ts`

O ranking combina:

- `45%` score lexical;
- `50%` score semântico por embeddings;
- `5%` bônus de recência para commits e PRs.

Essa ponderação favorece cobertura semântica, mas preserva sensibilidade a termos técnicos exatos.

### 8.7 Orquestracao da resposta

Arquivo principal: `src/services/qa/answer-service.ts`

Responsabilidades:

- resolver o projeto;
- carregar ou criar o índice;
- disparar reindexação em background se o índice estiver stale;
- gerar embedding da pergunta;
- recuperar os melhores chunks;
- solicitar a resposta ao provider de LLM;
- devolver projeto, resposta, chunks usados e índice.

### 8.8 Providers de LLM

Arquivos principais:

- `src/services/llm/provider-factory.ts`
- `src/services/llm/llm-provider.ts`
- `src/services/llm/shared.ts`
- `src/services/openai/openai-client.ts`
- `src/services/ollama/ollama-client.ts`

O projeto usa uma abstracao unica de provider:

- `createEmbeddings(texts, metadata)`
- `createAnswer(options)`

Isso permite reaproveitar o mesmo pipeline de Telegram, GitHub, storage, retrieval e segurança, independentemente do motor de IA.

#### OpenAI

Características:

- usa embeddings externos;
- usa `responses.create` com schema JSON estrito;
- registra uso e custo estimado por chamada;
- faz segunda tentativa curta se a primeira bater no limite de saída.

#### Ollama

Características:

- usa embeddings locais;
- usa chat local com `structured output`;
- registra uso sem custo externo;
- aplica `num_ctx` e `num_predict` configuráveis;
- retorna erros amigáveis quando o Ollama ou o modelo não estão disponíveis.

### 8.9 Persistência local

Arquivo principal: `src/services/storage/storage.ts`

O storage atual é baseado em arquivos JSON:

- `projects.json` para o registro de projetos;
- `indexes/<namespace>/<repoKey>.json` para índices;
- `usage-events.json` para eventos de uso.

As escritas são feitas de forma atômica simples:

- grava em arquivo temporário;
- renomeia para o nome final.

### 8.10 Controle de uso e custo

Arquivos principais:

- `src/services/usage/usage-tracker.ts`
- `src/services/usage/pricing.ts`

O sistema registra:

- provider;
- endpoint;
- modelo;
- tokens de entrada e saída;
- custo estimado em USD, quando aplicável;
- escopo por repositório.

## 9. Técnicas utilizadas

### 9.1 Retrieval augmented generation

O sistema não responde apenas com base no modelo. Ele executa retrieval sobre um índice local e envia ao LLM somente os trechos mais relevantes.

### 9.2 Chunking por arquivo e artefato histórico

Arquivos são divididos em faixas de linhas. Commits e PRs viram chunks dedicados. Isso melhora a rastreabilidade das citações.

### 9.3 Busca híbrida

A combinacao lexical + embeddings reduz dois problemas comuns:

- perda de termos exatos em busca puramente semântica;
- baixa cobertura conceitual em busca puramente lexical.

### 9.4 Structured output

As respostas são solicitadas em formato estruturado, com schema contendo:

- `answer`
- `confidence`
- `citations`
- `needs_refresh`

Isso reduz variabilidade e simplifica o parse.

### 9.5 Parse defensivo e fallback

Se a resposta estruturada vier truncada ou inválida, o sistema tenta:

- extrair o campo `answer` parcial;
- reduzir a confiança;
- marcar necessidade de refresh;
- devolver resposta útil em vez de falhar silenciosamente.

### 9.6 Mitigação de prompt injection

O sistema trata conteúdo do repositório como dado não confiável. Linhas com padrão de instrução suspeita são redigidas antes de irem ao modelo.

### 9.7 Rate limiting

Cada combinação `chat + usuário` passa por uma janela deslizante de limitação. Isso protege custo e reduz abuso.

### 9.8 Reindexação oportunista

Quando o índice está velho, o sistema responde com o melhor contexto atual disponível e dispara nova sincronização em background.

## 10. Persistência e estrutura de dados

### 10.1 Entidades principais

`ProjectRepository`

- chave local do projeto;
- owner;
- repo;
- aliases;
- branch padrão opcional;
- descrição opcional.

`ProjectIndex`

- repositório indexado;
- data de geração;
- branch padrão;
- head SHA;
- contagens;
- lista de chunks.

`IndexedChunk`

- identificador único;
- tipo: `file`, `readme`, `commit`, `pull_request`;
- titulo;
- `sourceRef`;
- conteúdo;
- timestamp;
- embedding opcional.

`UsageEvent`

- provider;
- endpoint;
- operação;
- modelo;
- volume de tokens;
- custo estimado;
- escopo por repositório.

### 10.2 Namespaces de índice

Os índices ficam separados por provider/modelo de embedding. Isso evita sobrescrever índices quando o usuário alterna entre OpenAI e Ollama.

Exemplo conceitual:

- `openai-text-embedding-3-small`
- `ollama-embeddinggemma`

## 11. Segurança, governança e resiliência

### 11.1 Controles presentes

O sistema atualmente implementa:

- segredo obrigatório de webhook do Telegram;
- assinatura HMAC obrigatória do GitHub;
- token administrativo;
- allowlist de IP para endpoints administrativos;
- allowlist de `chat_id`;
- rate limiting administrativo;
- rate limiting por usuário e chat;
- sanitização básica de prompt injection;
- mascaramento de segredos de alta confiança antes da indexação;
- resposta com citações para reduzir alucinação sem evidência;
- criptografia local dos arquivos de runtime;
- escrita atômica simples em disco.

### 11.2 Limites da segurança atual

Embora haja proteções úteis, a implementação atual não substitui uma arquitetura corporativa completa. Ainda faltam, por exemplo:

- RBAC administrativo;
- auditoria detalhada de operações administrativas;
- isolamento forte por repositório ou por usuário;
- SIEM, tracing e monitoramento externo;
- rotação automática de segredos.

### 11.3 Riscos mitigados parcialmente

Riscos tratados parcialmente:

- prompt injection em README, código ou comentários;
- spam no grupo;
- consulta por grupo não autorizado;
- tentativa de uso de webhook falsificado;
- truncamento de resposta estruturada.

Riscos ainda presentes ou apenas parcialmente controlados:

- acesso amplo demais do token do GitHub, se mal configurado;
- exposição de dados sensíveis em repositórios cujo acesso o bot possua;
- indisponibilidade do bot se o host local cair;
- perda de estado se o storage local estiver em disco efêmero.

## 12. Custos, providers e modos de execução

### 12.1 Modo OpenAI

Vantagens:

- maior qualidade média;
- respostas mais consistentes;
- melhor desempenho em perguntas abertas e inferenciais;
- setup mais simples.

Desvantagens:

- custo por uso;
- dependência de serviço externo;
- necessidade de billing e API key.

### 12.2 Modo Ollama

Vantagens:

- sem custo por token;
- dados processados localmente;
- bom para demonstração de stack local.

Desvantagens:

- qualidade depende fortemente do modelo e do hardware;
- maior variabilidade em respostas estruturadas;
- latência local pode crescer bastante;
- requer máquina sempre ligada se o bot depender do host local.

### 12.3 Ajustes atuais de operação

Defaults relevantes do estado atual:

- OpenAI com saída mais folgada e retrieval mais rico;
- Ollama com `qwen2.5:7b`, `embeddinggemma`, `contextLength=8192` e `maxOutputTokens=1200`.

Esses valores refletem um equilíbrio melhor entre riqueza de resposta e custo/latência do que os defaults iniciais mais econômicos.

## 13. Limites e restrições atuais

As principais limitações técnicas do sistema hoje são:

### 13.1 Persistência local em JSON

Isso simplifica o projeto, mas implica:

- ausência de consultas complexas;
- risco de concorrência em ambiente multi-instancia;
- necessidade de disco persistente no deploy;
- crescimento linear do arquivo de eventos de uso.

### 13.2 Escopo de indexação controlado

O sistema não indexa "todo e qualquer arquivo". Ele segue limites de quantidade, tamanho e extensão. Isso é bom para custo e performance, mas pode deixar partes do projeto fora do índice.

### 13.3 Sem memória conversacional real

Cada pergunta é tratada essencialmente como consulta isolada. O bot não mantém contexto persistente de conversa multi-turno além do texto da mensagem recebida.

### 13.4 Sem controle por usuário final

O controle de acesso atual é por grupo autorizado, não por identidade detalhada de cada usuário.

### 13.5 Cobertura de código apenas textual

O sistema não executa o repositório, não roda testes do projeto consultado, não interpreta binários e não infere comportamento dinâmico além do que está documentado ou implementado de forma legível nos artefatos indexados.

### 13.6 Descoberta dinâmica sujeita a ambiguidade

Quando o repositório não está cadastrado e a referência é apenas um nome muito genérico, a resolução pode depender de heurística ou exigir `owner/repo`.

## 14. Validação técnica realizada

O projeto possui validação automatizada local por meio de `build` e `test`.

Os testes cobrem, entre outros pontos:

- chunking de arquivos;
- resolução de projetos por linguagem natural;
- proteção contra hijack por URL explícita;
- suporte a `openai` e `ollama` no loader de configuração;
- fabrica de provider de LLM;
- ranking lexical no retriever;
- formatação de resposta para Telegram;
- quebra de mensagens grandes;
- sanitização de prompt injection;
- rate limiting;
- fallback de parse em JSON truncado;
- agrupamento de uso e custo por provider, modelo e operação.

Adicionalmente, o modo `Ollama` já foi validado manualmente com modelos locais instalados, e o modo `OpenAI` foi validado no fluxo real do bot com grupo de Telegram e repositórios consultados.

## 15. Recomendações de evolução

As evoluções com melhor relação custo-benefício são:

### 15.1 Persistência mais robusta

Migrar de JSON local para uma base como PostgreSQL ou SQLite com camada de acesso mais controlada.

### 15.2 Controle de acesso mais refinado

Adicionar:

- autorização por usuário do Telegram, e não apenas por grupo.

Observação:

- allowlist de owners/orgs e regra por repositório já existem para a descoberta dinâmica de privados;
- a evolução mais importante daqui para frente é levar o controle também para o nível de usuário do Telegram e, se necessário, para políticas diferentes por grupo.

### 15.3 Observabilidade

Adicionar:

- logs estruturados persistidos;
- dashboard de métricas;
- alertas de falha em webhook, sync e LLM.

### 15.4 Pipeline de reindexação mais robusto

Separar a reindexação em fila/worker para:

- evitar sobrecarga no processo principal;
- controlar prioridade;
- permitir retries e visibilidade operacional.

### 15.5 Melhorias de retrieval

Possíveis avanços:

- re-ranking local;
- sumarização de chunks antes da resposta;
- filtros por tipo de artefato;
- peso dinâmico por pergunta.

### 15.6 Hardening adicional

Adicionar:

- mascaramento ainda mais forte de segredos detectados em contexto;
- trilha de eventos de segurança;
- rotação assistida de segredos.

## 16. Conclusão

O sistema atual entrega uma base técnica consistente para consulta assistida de repositórios via Telegram. A solução está acima do nível de experimento simples porque já combina integrações reais, retrieval, indexação, segurança básica, custo monitorado, dualidade de provider e documentação operacional.

Ao mesmo tempo, é importante reconhecer o posicionamento correto do projeto: trata-se de um backend interno pragmático, útil e funcional, mas ainda com escolhas de simplicidade intencionais, especialmente em persistência, operação e governança fina.

Em outras palavras, a plataforma já é suficientemente madura para demonstração, uso interno controlado e evolução incremental, mas ainda não deve ser tratada como produto corporativo final sem reforços adicionais de operação, storage e segurança.

## 17. Anexo A - Endpoints

### Endpoints públicos de operação

- `GET /health`
- `POST /webhooks/telegram`
- `POST /webhooks/github`

### Endpoints administrativos

- `GET /admin/projects`
- `GET /admin/usage`
- `POST /admin/projects`
- `POST /admin/projects/:key/sync`

## 18. Anexo B - Variáveis de configuração mais importantes

### Telegram

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ALLOWED_CHAT_IDS`
- `TELEGRAM_SECRET_TOKEN`
- `TELEGRAM_RATE_LIMIT_WINDOW_MS`
- `TELEGRAM_RATE_LIMIT_MAX_REQUESTS`

### Admin

- `ADMIN_API_TOKEN`
- `ADMIN_ALLOWED_IPS`
- `ADMIN_RATE_LIMIT_WINDOW_MS`
- `ADMIN_RATE_LIMIT_MAX_REQUESTS`

### Provider

- `LLM_PROVIDER=openai|ollama`

### OpenAI

- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `OPENAI_EMBEDDING_MODEL`
- `OPENAI_REASONING_EFFORT`
- `OPENAI_TEXT_VERBOSITY`
- `OPENAI_MAX_OUTPUT_TOKENS`

### Ollama

- `OLLAMA_BASE_URL`
- `OLLAMA_CHAT_MODEL`
- `OLLAMA_EMBEDDING_MODEL`
- `OLLAMA_REQUEST_TIMEOUT_MS`
- `OLLAMA_CONTEXT_LENGTH`
- `OLLAMA_MAX_OUTPUT_TOKENS`

### GitHub

- `GITHUB_TOKEN`
- `GITHUB_APP_ID`
- `GITHUB_APP_PRIVATE_KEY`
- `GITHUB_INSTALLATION_ID`
- `GITHUB_ALLOWED_OWNERS`
- `GITHUB_ALLOWED_REPOS`
- `GITHUB_WEBHOOK_SECRET`

### Indexação e resposta

- `INDEX_STORAGE_DIR`
- `STORAGE_ENCRYPTION_KEY`
- `INDEX_MAX_FILES`
- `INDEX_MAX_FILE_BYTES`
- `INDEX_COMMITS_LIMIT`
- `INDEX_PRS_LIMIT`
- `INDEX_FILE_CHUNK_CHARS`
- `ANSWER_TOP_K`
- `ANSWER_CONTEXT_CHARS_PER_CHUNK`
- `INDEX_STALE_HOURS`

## 19. Anexo C - Arquivos centrais do código

Arquivos mais importantes para entendimento rapido do sistema:

- `src/app.ts`
- `src/config/env.ts`
- `src/services/qa/answer-service.ts`
- `src/services/indexing/repository-indexer.ts`
- `src/services/github/github-client.ts`
- `src/services/llm/shared.ts`
- `src/services/openai/openai-client.ts`
- `src/services/ollama/ollama-client.ts`
- `src/services/telegram/telegram-bot-service.ts`
- `src/services/storage/storage.ts`
- `src/services/usage/usage-tracker.ts`
