import fullProfile from "@content/profile.json";
import { ownerName, withOwnerName } from "@lib/owner";

export const profile = {
  ...fullProfile,
  name: ownerName,
  description: withOwnerName(fullProfile.description),
};
