import { name as fullName, shortName } from "@content/profile.json";
import { privacyMode } from "@lib/feature-flags";

export const ownerName = privacyMode ? shortName : fullName;

export function withOwnerName(text: string): string {
  return privacyMode ? text.replaceAll(fullName, shortName) : text;
}

export function withOwnerNameIn<T>(value: T): T {
  return privacyMode ? (JSON.parse(withOwnerName(JSON.stringify(value))) as T) : value;
}
