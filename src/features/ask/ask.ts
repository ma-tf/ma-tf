import type { AskPageJudgment, PublishedPage } from "@features/ask/published-page";

import { answerAsk } from "@features/ask/answer";
import generatedCorpus from "@features/ask/published-pages.generated.json";
import { judgeAskPages } from "@features/ask/typesafe-ai";
import { siteUrl } from "@features/discovery/catalog";
import { withoutCvEntries } from "@lib/cv";
import { withOwnerNameIn } from "@lib/owner";
import { enrich } from "@lib/server/wide-event";

export type AskAnswer = { sources: PublishedPage[]; summary?: string };

export type AskResult = { page: PublishedPage } | { summary: string };

export type AskStep = { results: AskResult[] } | { error: "NO_RESULTS" };

const relevanceFloor = 0.85;
const answerabilityFloor = 0.85;

const corpusPages = withoutCvEntries(withOwnerNameIn(generatedCorpus).pages, "url", "content");

const sourceBlacklist = [`${siteUrl}/`];

type AskSelection = { supported: boolean; sources: PublishedPage[] };

function rankSources(judgment: AskPageJudgment, summarize: boolean): AskSelection {
  const ranked = judgment.pageRelevance
    .filter(({ page }) => !sourceBlacklist.includes(page.url))
    .filter(({ probability }) => probability > relevanceFloor)
    .sort((a, b) => b.probability - a.probability);

  const sources = ranked.map(({ page }) => page);
  const supported =
    sources.length > 0 && !(summarize && judgment.answerability <= answerabilityFloor);

  enrich({
    ask: {
      decision_gate: {
        supported,
        source_count: ranked.length,
        top_relevance: ranked[0]?.probability,
      },
    },
  });

  return { supported, sources };
}

export async function ask(
  question: string,
  summarize: boolean,
  signal: AbortSignal,
): Promise<AskAnswer | null> {
  const judgment = await judgeAskPages(question, corpusPages, signal);
  const selection = rankSources(judgment, summarize);

  if (!selection.supported) return null;
  if (!summarize) return { sources: selection.sources };

  return {
    sources: selection.sources,
    summary: await answerAsk(question, selection.sources, signal),
  };
}

export function streamAsk(
  question: string,
  summarize: boolean,
  signal: AbortSignal,
): readonly Promise<AskStep>[] {
  const prepared = judgeAskPages(question, corpusPages, signal).then((judgment) =>
    rankSources(judgment, summarize),
  );

  const pageWork: Promise<AskStep> = prepared.then((selection) =>
    selection.supported
      ? { results: selection.sources.map((page): AskResult => ({ page })) }
      : { error: "NO_RESULTS" },
  );

  const answerWork: Promise<AskStep> = prepared.then(async (selection) =>
    selection.supported
      ? { results: [{ summary: await answerAsk(question, selection.sources, signal) }] }
      : { results: [] },
  );

  return summarize ? [pageWork, answerWork] : [pageWork];
}
