import { UserFacingError } from "../../errors.js";
import type { AnswerResult, AppConfig, IndexedChunk, ProjectIndex, ProjectRepository } from "../../domain/types.js";
import { RepositoryIndexer } from "../indexing/repository-indexer.js";
import type { LLMProvider } from "../llm/llm-provider.js";
import { hasExplicitRepositoryHint } from "../projects/project-reference.js";
import { ProjectResolver } from "../projects/project-resolver.js";
import { Retriever } from "./retriever.js";

export interface ResolvedAnswer {
  project: ProjectRepository;
  answer: AnswerResult;
  supportingChunks: IndexedChunk[];
  index: ProjectIndex;
}

export class AnswerService {
  constructor(
    private readonly projectResolver: ProjectResolver,
    private readonly indexer: RepositoryIndexer,
    private readonly retriever: Retriever,
    private readonly llmProvider: LLMProvider,
    private readonly config: AppConfig["answering"]
  ) {}

  async answerQuestion(question: string): Promise<ResolvedAnswer> {
    const project = await this.projectResolver.resolveFromQuestion(question);
    if (!project) {
      throw new UserFacingError(
        hasExplicitRepositoryHint(question)
          ? "Nao consegui acessar ou identificar o repositorio citado. Se ele for privado, o token do GitHub do bot precisa ter acesso, e a descoberta dinamica precisa permitir esse owner/repositorio."
          : "Nao consegui identificar o repositorio. Cite o nome do projeto, ou use algo como 'repo: owner/nome-do-repo sua pergunta'."
      );
    }

    let index = await this.indexer.getIndex(project.key);
    if (!index) {
      index = await this.indexer.syncProject(project);
    }

    const isStale = this.indexer.isStale(index);
    if (isStale) {
      this.indexer.triggerSync(project);
    }

    const [queryEmbedding] = await this.llmProvider.createEmbeddings([question], {
      operation: "embedding_query",
      repoKey: project.key
    });
    const matches = this.retriever.search(index, question, this.config.topK, queryEmbedding);
    if (!matches.length) {
      throw new UserFacingError(
        `Ainda nao encontrei contexto suficiente indexado para responder sobre ${project.key}.`
      );
    }

    const supportingChunks = matches.map((match) => match.chunk);
    const answer = await this.llmProvider.createAnswer({
      repoKey: project.key,
      projectLabel: `${project.owner}/${project.repo}`,
      question,
      contextChunks: supportingChunks,
      staleIndex: isStale,
      maxContextCharsPerChunk: this.config.maxContextCharsPerChunk
    });

    return {
      project,
      answer,
      supportingChunks,
      index
    };
  }
}
