import { join } from "node:path";
import { defineConfig } from "drizzle-kit";
import { pigmentoHome } from "./lib/home";

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./lib/db/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: join(pigmentoHome(), "pigmento.db"),
  },
  verbose: true,
  strict: true,
});
