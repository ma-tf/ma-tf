import fullProfile from "@content/profile.json";
import { privacyMode } from "@lib/feature-flags";
import { ownerName, withOwnerName } from "@lib/owner";

export const profile = {
  ...fullProfile,
  name: ownerName,
  description: withOwnerName(fullProfile.description),
  linkedin: privacyMode ? undefined : fullProfile.linkedin,
};
