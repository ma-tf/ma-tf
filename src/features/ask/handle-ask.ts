import { ask, streamAsk, type AskAnswer } from "@features/ask/ask";
import { readJson } from "@features/ask/json";
import { failureStream, runStream } from "@features/ask/nlweb-stream";
import {
  isSupportedResponseFormat,
  NLWebAskRequestSchema,
  requestedSummarize,
  wantsStream,
} from "@features/ask/request";
import { answerResponse, failureResponses } from "@features/ask/response";
import { sseResponse } from "@features/ask/sse";
import { captureError, deferEmission, enrich } from "@lib/server/wide-event";

export async function handleAsk(request: Request): Promise<Response> {
  const parsed = await readJson(NLWebAskRequestSchema, request);

  if (!parsed) {
    enrich({ outcome: "invalid_request" });
    return new Response(null, { status: 400, headers: { Vary: "Accept" } });
  }

  const streaming = wantsStream(request.headers.get("Accept"), parsed.prefer?.streaming === true);
  const supported = isSupportedResponseFormat(parsed.prefer);
  const summarize = requestedSummarize(parsed.prefer);

  enrich({
    ask: {
      summarize,
      stream: streaming,
      question_length: parsed.query.text.length,
    },
  });

  const respondJson = async (): Promise<Response> => {
    if (!supported) {
      enrich({ outcome: "unsupported_format" });
      return Response.json(failureResponses.UNSUPPORTED_FORMAT, {
        headers: { Vary: "Accept" },
      });
    }

    if (summarize === undefined) {
      enrich({ outcome: "unsupported_mode" });
      return Response.json(failureResponses.UNSUPPORTED_MODE, { headers: { Vary: "Accept" } });
    }

    let answer: AskAnswer | null;

    try {
      answer = await ask(parsed.query.text, summarize, request.signal);
    } catch (error) {
      captureError(error, { phase: "ask" });
      enrich({ outcome: "internal_error" });

      return Response.json(failureResponses.INTERNAL_ERROR, { headers: { Vary: "Accept" } });
    }

    if (answer === null) {
      enrich({ outcome: "no_results" });
      return Response.json(failureResponses.NO_RESULTS, { headers: { Vary: "Accept" } });
    }

    enrich({ outcome: "success" });
    return Response.json(answerResponse(answer), { headers: { Vary: "Accept" } });
  };

  const respondSse = (): Response => {
    if (!supported) {
      enrich({ outcome: "unsupported_format" });
      return sseResponse(failureStream("UNSUPPORTED_FORMAT"));
    }

    if (summarize === undefined) {
      enrich({ outcome: "unsupported_mode" });
      return sseResponse(failureStream("UNSUPPORTED_MODE"));
    }

    deferEmission();

    return sseResponse(
      runStream(summarize, streamAsk(parsed.query.text, summarize, request.signal)),
    );
  };

  return streaming ? respondSse() : await respondJson();
}
