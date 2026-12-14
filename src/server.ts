import { createApp } from "./app.js";
import { systemClock } from "./services/clock.js";
import { randomCodeGenerator } from "./services/codeGenerator.js";

const port = Number(process.env.PORT ?? 3004);
const baseUrl = process.env.BASE_URL ?? "http://localhost:3004";

const app = createApp({
  clock: systemClock,
  generateCode: randomCodeGenerator,
  config: {
    baseUrl,
    blockedHosts: process.env.BLOCKED_HOSTS,
    trustProxy: Boolean(process.env.TRUST_PROXY),
  },
});

app.listen(port, () => {
  console.log(`URL shortener listening on port ${port}`);
});
