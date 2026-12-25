import { homedir } from "node:os";
import { join } from "node:path";

export function pigmentoHome(): string {
  return process.env.PIGMENTO_HOME ?? join(homedir(), ".pigmento");
}
