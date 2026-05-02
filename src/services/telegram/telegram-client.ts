import type { AppConfig } from "../../domain/types.js";

const TELEGRAM_TEXT_LIMIT = 3900;

export class TelegramClient {
  private readonly baseUrl: string;

  constructor(config: AppConfig["telegram"]) {
    this.baseUrl = `https://api.telegram.org/bot${config.botToken}`;
  }

  async sendMessage(chatId: number, text: string, replyToMessageId?: number): Promise<void> {
    const chunks = splitTelegramMessage(text, TELEGRAM_TEXT_LIMIT);

    for (const [index, chunk] of chunks.entries()) {
      const payload = {
        chat_id: chatId,
        text: chunk,
        reply_to_message_id: index === 0 ? replyToMessageId : undefined,
        allow_sending_without_reply: true,
        disable_web_page_preview: true
      };

      const response = await fetch(`${this.baseUrl}/sendMessage`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Telegram sendMessage failed: ${response.status} ${body}`);
      }
    }
  }
}

export function splitTelegramMessage(text: string, limit = TELEGRAM_TEXT_LIMIT): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (normalized.length <= limit) {
    return [normalized];
  }

  const chunks: string[] = [];
  let remaining = normalized;

  while (remaining.length > limit) {
    const slice = remaining.slice(0, limit);
    const splitIndex = findBestSplitIndex(slice);
    chunks.push(remaining.slice(0, splitIndex).trim());
    remaining = remaining.slice(splitIndex).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }

  return chunks.filter(Boolean);
}

function findBestSplitIndex(slice: string): number {
  const candidates = ["\n\n", "\n", ". ", "; ", ", ", " "];

  for (const candidate of candidates) {
    const index = slice.lastIndexOf(candidate);
    if (index >= Math.floor(slice.length * 0.6)) {
      return index + candidate.length;
    }
  }

  return slice.length;
}
