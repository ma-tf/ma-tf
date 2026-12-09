import { getCollection } from "astro:content";

const PHOTO_ENTRY = "photography/20250118_Luxembourg_3_17";

export async function getGreetingCaption(): Promise<string | undefined> {
  const photographs = await getCollection("photography");
  return photographs.find((p) => p.data.image === PHOTO_ENTRY)?.body?.trim();
}
