import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export async function ensureDir(targetPath: string): Promise<void> {
  await mkdir(targetPath, { recursive: true, mode: 0o700 });
}

export async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

export interface JsonFileOptions {
  encryptionSecret?: string;
}

interface EncryptedJsonPayload {
  __encrypted: true;
  algorithm: "aes-256-gcm";
  iv: string;
  tag: string;
  ciphertext: string;
}

export async function readJsonFile<T>(
  targetPath: string,
  fallback: T,
  options: JsonFileOptions = {}
): Promise<T> {
  try {
    const content = await readFile(targetPath, "utf8");
    const parsed = JSON.parse(content) as T | EncryptedJsonPayload;
    if (isEncryptedPayload(parsed)) {
      if (!options.encryptionSecret) {
        throw new Error(`Missing encryption secret for ${targetPath}.`);
      }

      return JSON.parse(decryptJsonPayload(parsed, options.encryptionSecret)) as T;
    }

    return parsed as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return fallback;
    }

    throw error;
  }
}

export async function writeJsonFile(
  targetPath: string,
  value: unknown,
  options: JsonFileOptions = {}
): Promise<void> {
  const dir = path.dirname(targetPath);
  await ensureDir(dir);

  const temporaryPath = `${targetPath}.tmp`;
  const content = options.encryptionSecret
    ? JSON.stringify(encryptJsonValue(value, options.encryptionSecret), null, 2)
    : JSON.stringify(value, null, 2);

  await writeFile(temporaryPath, content, {
    encoding: "utf8",
    mode: 0o600
  });
  await rename(temporaryPath, targetPath);
}

export async function removeFile(targetPath: string): Promise<void> {
  await rm(targetPath, { force: true });
}

function encryptJsonValue(value: unknown, secret: string): EncryptedJsonPayload {
  const key = deriveEncryptionKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(value);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    __encrypted: true,
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };
}

function decryptJsonPayload(payload: EncryptedJsonPayload, secret: string): string {
  const key = deriveEncryptionKey(secret);
  const decipher = createDecipheriv(
    payload.algorithm,
    key,
    Buffer.from(payload.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(payload.tag, "base64"));

  return Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "base64")),
    decipher.final()
  ]).toString("utf8");
}

function deriveEncryptionKey(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

function isEncryptedPayload(value: unknown): value is EncryptedJsonPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "__encrypted" in value &&
    (value as { __encrypted?: unknown }).__encrypted === true
  );
}
