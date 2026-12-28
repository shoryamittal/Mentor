import { unzipSync, strFromU8 } from "fflate";

// Read only the package and its spine as inert XML. No markup enters the page.
export function epubText(input: Uint8Array) {
  if (input.length > 16_000_000) throw Error("Large book");
  let remaining = 12_000_000;
  const files = unzipSync(input, {
    filter(entry) {
      if (!/\.(xml|opf|xhtml|html|htm)$/i.test(entry.name)) return false;
      remaining -= entry.originalSize;
      if (remaining < 0) throw Error("Large book");
      return true;
    },
  });
  function xml(name: string) {
    const content = strFromU8(files[name]);
    if (/<!ENTITY/i.test(content)) throw Error("Invalid book");
    const doc = new DOMParser().parseFromString(content, "application/xml");
    if (doc.querySelector("parsererror")) throw Error("Invalid chapter");
    return doc;
  }
  const path = xml("META-INF/container.xml")
    .querySelector("rootfile")
    ?.getAttribute("full-path");
  if (!path) throw Error("Missing package");
  const book = xml(path);
  const manifest = new Map(
    [...book.querySelectorAll("manifest item")].map((el) => [
      el.getAttribute("id"),
      el.getAttribute("href"),
    ]),
  );
  const chapters: string[] = [];
  const visited = new Set<string>();
  for (const entry of book.querySelectorAll("spine itemref")) {
    const href = manifest.get(entry.getAttribute("idref"));
    if (!href) continue;
    const name = decodeURIComponent(
      new URL(href, "https://book.invalid/" + path).pathname.slice(1),
    );
    if (!Object.hasOwn(files, name) || visited.has(name)) continue;
    visited.add(name);
    const doc = xml(name);
    doc.querySelectorAll("style,script,nav,svg").forEach((e) => e.remove());
    for (const e of doc.querySelectorAll("p,h1,h2,h3,h4,h5,h6,br,div,li"))
      e.after(doc.createTextNode("\n"));
    chapters.push(doc.querySelector("body")?.textContent || "");
  }
  return chapters.join("\n");
}
