import type { AstroIntegration } from "astro";

import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

type ConfigSetup = Parameters<NonNullable<AstroIntegration["hooks"]["astro:config:setup"]>>[0];

type FlagName = `PUBLIC_${string}`;

export function flagIn(name: FlagName, mode: string, root: string): boolean {
  return loadEnv(mode, root, "PUBLIC_")[name] === "true";
}

export function flagAtSetup(
  name: FlagName,
  { command, config }: Pick<ConfigSetup, "command" | "config">,
): boolean {
  return flagIn(name, command === "dev" ? "development" : "production", fileURLToPath(config.root));
}
