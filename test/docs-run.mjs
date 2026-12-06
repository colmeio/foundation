import { readFileSync } from "node:fs";
import { mdToHtml } from "../src/docs/render.js";

const md = readFileSync("content/agentic-docs.md", "utf8");
const resolveImage = (url) => {
  const file = url.replace(/^diagrams\//, "");
  if (!/^[\w-]+\.svg$/.test(file)) throw new Error("bad image path " + url);
  const svg = readFileSync("content/diagrams/" + file, "utf8");
  if (!svg.startsWith("<svg")) throw new Error("not an svg: " + url);
  if (!/<\/svg>\s*$/.test(svg)) throw new Error("unterminated svg: " + url);
  return svg;
};

const { title, intro, sections, toc, html } = mdToHtml(md, resolveImage);

let pass = 0;
const fails = [];
const ok = (cond, msg) => {
  if (cond) pass++;
  else fails.push(msg);
};

ok(title === "How this gallery makes itself", "title mismatch: " + JSON.stringify(title));
ok(toc.length === 11, "toc length " + toc.length + " != 11");
ok(new Set(toc.map((t) => t.id)).size === 11, "toc ids not unique");
ok(
  toc.every((t, i) => t.title.startsWith(String(i + 1) + ".")),
  "toc titles not numbered 1..11 in order"
);
ok(intro.includes('<blockquote class="doc-quote">This is a long read'), "intro blockquote missing");
ok((intro.match(/<p>/g) || []).length >= 2, "intro paragraphs missing");

for (const t of toc) {
  ok(html.includes(`<section class="doc-section" id="${t.id}">`), "section missing: " + t.id);
}
ok(sections.every((s) => s.blocks.length > 0), "empty section blocks");

ok((html.match(/<figure class="doc-fig">/g) || []).length === 4, "figure count != 4");
ok((html.match(/<figcaption>/g) || []).length === 4, "figcaption count != 4");
ok((html.match(/<svg /g) || []).length === 4, "svg count != 4");
ok((html.match(/<div class="doc-table-wrap">/g) || []).length === 2, "table count != 2");
ok((html.match(/<ul class="doc-list">/g) || []).length >= 4, "ul count < 4");
ok((html.match(/<ol class="doc-list">/g) || []).length === 1, "ol count != 1");
ok((html.match(/<blockquote class="doc-quote">/g) || []).length === 1, "blockquote count != 1");

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
ok(new Set(ids).size === ids.length, "duplicate ids across inlined svgs: " + ids.join(","));

ok(!html.includes("**"), "raw bold markers left");
ok(!html.includes("]("), "raw link markers left");
ok(!html.includes("```"), "raw code fence left");
ok(!html.includes("<pre"), "unexpected code fence rendered");
ok(!html.includes("subgraph"), "mermaid source leaked into html");
ok(!html.includes("flowchart"), "mermaid source leaked into html");
ok(!/^#{1,2} /m.test(html), "raw heading markers left");

ok((html.match(/class="doc-link"/g) || []).length >= 8, "fewer than 8 links rendered");
const PORTFOLIO = "https://colmeio.github.io/";
const portfolioLinks = html.match(/href="https:\/\/colmeio\.github\.io\/"/g) || [];
ok(portfolioLinks.length === 18, "portfolio links " + portfolioLinks.length + " != 18 (15 prose + caption + 2 human)");
ok(!/<a [^>]*>\s*<a /.test(html), "nested anchors in the docs html");
const noSvg = html.replace(/<svg[\s\S]*?<\/svg>/g, "");
const withoutPortfolioLinks = noSvg.replace(/<a class="doc-link" href="https:\/\/colmeio\.github\.io\/"[^>]*>[\s\S]*?<\/a>/g, "");
ok(!/Daniel/.test(withoutPortfolioLinks), "unlinked Daniel mention in the docs prose or captions");
ok(!/\bhuman being\b/.test(withoutPortfolioLinks), "unlinked human mention in the docs prose");
const castCaption = (html.match(/<figcaption>[\s\S]*?<\/figcaption>/) || [""])[0];
ok(/<a class="doc-link" href="https:\/\/colmeio\.github\.io\/" rel="noopener">Daniel<\/a>/.test(castCaption), "cast caption does not link Daniel: " + castCaption.slice(0, 80));

const { HUMAN_URL, linkHuman } = await import("../src/human.js");
ok(HUMAN_URL === PORTFOLIO, "HUMAN_URL mismatch");
const link = '<a class="human-link" href="https://colmeio.github.io/" rel="noopener">Daniel</a>';
ok(linkHuman("REDIRECTED by Daniel 2026-12-04") === "REDIRECTED by " + link + " 2026-12-04", "linkHuman plain name");
ok(linkHuman("Daniel's session") === link + "'s session", "linkHuman keeps the possessive outside the anchor");
ok(linkHuman("Daniela and Daniele") === "Daniela and Daniele", "linkHuman over-matches a longer name");
ok(linkHuman("&lt;b&gt;Daniel&lt;/b&gt;") === "&lt;b&gt;" + link + "&lt;/b&gt;", "linkHuman must not touch escaped entities");
ok(linkHuman("no name here") === "no name here", "linkHuman changed text without a mention");
ok(linkHuman("Daniel", "doc-link") === link.replace("human-link", "doc-link"), "linkHuman custom class");
ok(html.includes("hermes-agent.nousresearch.com"), "hermes reference missing");
ok(html.includes("docs.docker.com"), "docker reference missing");
ok(html.includes("docs.github.com"), "github reference missing");
ok(html.includes("vite.dev"), "vite reference missing");
ok(html.includes("1e-14"), "math detail (1e-14) lost");
ok(!html.includes("Contents:"), "old contents line still present");
ok(html.includes("a snapshot baked into the build"), "section 8 feed update missing");

const snap = JSON.parse(readFileSync("src/live/snapshot.json", "utf8"));
ok(snap.loop === "foundation", "snapshot loop field");
ok(typeof snap.status === "string", "snapshot status field");
ok(typeof snap.ts === "number" && snap.ts > 1.7e9, "snapshot ts field");
ok(typeof snap.heartbeat === "number" && snap.heartbeat > 1.7e9, "snapshot heartbeat field");
ok(
  Array.isArray(snap.queue) && snap.queue.length >= 8 && snap.queue.every((q) => q && typeof q.id === "string" && typeof q.status === "string"),
  "snapshot queue shape " + (snap.queue || []).length
);
ok(!!(snap.last_tick && snap.last_tick.summary), "snapshot last_tick summary missing");
ok(!!snap.budget, "snapshot budget missing");
ok(!!snap.site, "snapshot site missing");
ok(
  Array.isArray(snap.log) &&
    snap.log.length >= 3 &&
    snap.log.length <= 17 &&
    snap.log[0].status === "current" &&
    snap.log.at(-1).status === "next" &&
    snap.log.filter((e) => e.status === "done").length <= 15 &&
    snap.log.every((e) => Number(e.ts) >= 0 && typeof e.text === "string" && e.text.length > 0 && typeof e.by === "string" && typeof e.model === "string") &&
    !/[—–]/.test(JSON.stringify(snap.log)),
  "snapshot log shape (current first, <=15 done, next last, no em-dash) " + (snap.log || []).map((e) => e.status).join(",")
);

const feedSrc = readFileSync("src/live/feed.js", "utf8");
ok(feedSrc.includes("raw.githubusercontent.com/colmeio/foundation/live/state-live.json"), "feed url missing");
ok(feedSrc.includes("60000"), "60s refresh missing");
ok(feedSrc.includes("visibilitychange"), "visible-refetch missing");

console.log("docs-run:", pass, "checks passed,", fails.length, "failed");
if (fails.length) {
  for (const f of fails) console.log("FAIL:", f);
  process.exit(1);
}
