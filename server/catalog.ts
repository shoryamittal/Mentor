import trainingRecords from "../training/manifest.json" with { type: "json" };
import pages from "./catalog.json" with { type: "json" };
import type { Reading } from "../src/shared.ts";
import mentors from "./canon.json" with { type: "json" };

const index = pages.map(({ terms, ...page }) => ({
  page,
  title: page.title.toLowerCase(),
  keywords: new Set(terms.split(" ")),
  name: mentors.find((m) => m.slug === page.slug)!.name.toLowerCase(),
}));

const byUrl = new Map(index.map((d) => [d.page.url, d]));
const trainingIndex = trainingRecords.map(({ url, slug, kind, words }) => {
  const item = byUrl.get(url);
  const signedSection =
    slug === "charlie-munger" &&
    url === "https://www.berkshirehathaway.com/letters/2014ltr.pdf";
  if (!item || (item.page.slug !== slug && !signedSection))
    throw Error("Missing source for " + slug);

  const title = !signedSection
    ? item.page.title
    : "Vice Chairman’s Thoughts · Berkshire Hathaway 2014";
  return {
    ...item,
    keywords: signedSection ? new Set<string>() : item.keywords,
    name: mentors.find((m) => m.slug === slug)!.name.toLowerCase(),
    title: title.toLowerCase(),
    page: { title, url, kind, slug, words },
  };
});
export function searchCatalog(
  query: string,
  slug: string,
  limit: number,
  except = "",
  trainingOnly = false,
) {
  const words = [
    ...new Set(query.toLowerCase().match(/[a-z0-9]+/g) ?? []),
  ].slice(0, 12);
  const matches = (trainingOnly ? trainingIndex : index)
    .filter(
      (d) =>
        (!slug || d.page.slug === slug) &&
        d.page.url !== except &&
        (!except || !d.page.discovery),
    )
    .map((d) => {
      const score = words.reduce(
        (sum, w) =>
          sum +
          (d.title.includes(w)
            ? 5
            : d.name.includes(w)
              ? 3
              : d.keywords.has(w)
                ? 2
                : 0),
        0,
      );
      return { page: d.page, score };
    })
    .filter((d) => !words.length || d.score > 0)
    .sort((a, b) => b.score - a.score);
  return {
    total: matches.length,
    pages: matches.slice(0, limit).map((d) => d.page),
  };
}

// Learn secondary vocabulary only from documents linked to a checked note.
// Never promote index text or keywords to evidence.
export function secondaryTerms(s: Reading) {
  const doc = index.find((d) => d.page.url === s.url && d.page.slug === s.slug);
  return doc ? [...doc.keywords] : [];
}

// Also look for an independent page on the actual question. Keep the
// question server-side and never send it in a URL or to an external site.
const skip = new Set(
  "this that what which they how with which about give some than only like should have will would want into need under after help more from when make than doing could where while trying other just much better work advice today think your them their there start using avoid time best before".split(
    " ",
  ),
);
export function relatedPage(question: string, note: Reading) {
  const words =
    question
      .toLowerCase()
      .replace(/@[\w-]+/g, "")
      .match(/[a-z0-9]{4,}/g)
      ?.filter((w) => !skip.has(w)) ?? [];
  if (!words.length) return;
  const unique = [...new Set(words)].slice(0, 12);
  const top = index
    .filter(
      (d) =>
        d.page.slug === note.slug &&
        d.page.url !== note.url &&
        !d.page.discovery,
    )
    .map((d) => {
      const title = new Set(d.title.match(/[a-z0-9]+/g));
      const score = unique.reduce(
        (sum, w) => sum + (title.has(w) ? 3 : d.keywords.has(w) ? 1 : 0),
        0,
      );
      return { page: d.page, score };
    })
    .sort((a, b) => b.score - a.score)[0];
  return top && top.score >= 2 ? top.page : undefined;
}
