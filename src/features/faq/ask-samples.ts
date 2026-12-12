import { cvPublished } from "@lib/cv";

export const askSamples: readonly string[] = [
  "What have you built?",
  cvPublished ? "Where is your CV?" : "What do you write about?",
  "What is this site about?",
  "Can AI agents read this site?",
];
