import { UserFacingError } from "../../errors.js";
import type { AnswerCitation, AppConfig, TelegramMessage, TelegramUpdate } from "../../domain/types.js";
import { AnswerService } from "../qa/answer-service.js";
import { hasExplicitRepositoryHint } from "../projects/project-reference.js";
import { SlidingWindowRateLimiter } from "../security/rate-limiter.js";
import { TelegramClient } from "./telegram-client.js";

export class TelegramBotService {
  private readonly rateLimiter: SlidingWindowRateLimiter;

  constructor(
    private readonly config: AppConfig["telegram"],
    private readonly answerService: AnswerService,
    private readonly telegramClient: TelegramClient
  ) {
    this.rateLimiter = new SlidingWindowRateLimiter(
      config.rateLimitWindowMs,
      config.rateLimitMaxRequests
    );
  }

  async handleUpdate(update: TelegramUpdate): Promise<void> {
    const message = update.message ?? update.edited_message;
    if (!message?.text?.trim()) {
      return;
    }

    if (!this.isAllowedChat(message.chat.id)) {
      await this.telegramClient.sendMessage(
        message.chat.id,
        "Este grupo nao esta autorizado para consultar este bot.",
        message.message_id
      );
      return;
    }

    const rateLimitKey = `${message.chat.id}:${message.from?.id ?? "unknown"}`;
    const rateLimitDecision = this.rateLimiter.consume(rateLimitKey);
    if (!rateLimitDecision.allowed) {
      await this.telegramClient.sendMessage(
        message.chat.id,
        "Muitas consultas em pouco tempo. Aguarde alguns segundos e tente novamente.",
        message.message_id
      );
      return;
    }

    try {
      const resolved = await this.answerService.answerQuestion(message.text);
      const text = this.formatAnswer(
        resolved.project.key,
        resolved.answer.answer,
        resolved.answer.confidence,
        resolved.answer.citations
      );

      await this.telegramClient.sendMessage(message.chat.id, text, message.message_id);
    } catch (error) {
      console.error("Telegram update handling failed", {
        chatId: message.chat.id,
        messageId: message.message_id,
        textLength: message.text.length,
        hasExplicitRepositoryHint: hasExplicitRepositoryHint(message.text),
        errorName: error instanceof Error ? error.name : "Error",
        errorMessage: error instanceof Error ? error.message : "Unexpected error"
      });

      const userMessage =
        error instanceof UserFacingError
          ? error.message
          : "Falhei ao consultar o repositorio agora. Verifique os logs do servico.";

      try {
        await this.telegramClient.sendMessage(message.chat.id, userMessage, message.message_id);
      } catch (sendError) {
        console.error("Failed to send Telegram fallback message", {
          chatId: message.chat.id,
          messageId: message.message_id,
          errorName: sendError instanceof Error ? sendError.name : "Error",
          errorMessage: sendError instanceof Error ? sendError.message : "Unexpected error"
        });
      }
    }
  }

  private isAllowedChat(chatId: number): boolean {
    return this.config.allowedChatIds.includes(chatId);
  }

  private formatAnswer(
    repoKey: string,
    answer: string,
    confidence: string,
    citations: AnswerCitation[]
  ): string {
    const formattedAnswer = formatTelegramAnswerBody(answer);
    const sources = citations.length
      ? citations
          .slice(0, 6)
          .map((citation) => `- ${citation.chunkId}: ${citation.reason}`)
          .join("\n")
      : "- sem citacoes retornadas pelo modelo";

    return [
      `Repositorio: ${repoKey}`,
      `Confianca: ${confidence}`,
      "",
      formattedAnswer,
      "",
      "Fontes:",
      sources
    ].join("\n");
  }
}

export function formatTelegramAnswerBody(answer: string): string {
  const normalized = answer.replace(/\r\n/g, "\n").trim();
  const lines = normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const formattedLines = lines.flatMap((line) => splitInlineListLine(line));
  return formattedLines.join("\n");
}

function splitInlineListLine(line: string): string[] {
  const match = line.match(/^([^:\n]{3,80}):\s+(.+)$/);
  if (!match) {
    return [line];
  }

  const heading = match[1]?.trim();
  const body = match[2]?.trim();
  if (!heading || !body || body.includes("\n")) {
    return [line];
  }

  const separators = body.match(/,\s+/g)?.length ?? 0;
  if (separators < 2) {
    return [line];
  }

  const items = body
    .split(/,\s+(?=[A-Za-z0-9`])/)
    .map((item) => item.trim())
    .filter(Boolean);

  if (items.length < 3) {
    return [line];
  }

  return [`${heading}:`, ...items.map((item) => `- ${item}`)];
}
