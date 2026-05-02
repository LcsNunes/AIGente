import { buildApp } from "./app.js";

async function main(): Promise<void> {
  const { app, config } = await buildApp();
  await app.listen({
    host: config.host,
    port: config.port
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
