import { linkHuman } from "../human.js";

const esc = (s) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "s";

function inline(src) {
  let out = esc(src);
  out = out.replace(/`([^`]+)`/g, '<code class="doc-code">$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a class="doc-link" href="$2" rel="noopener">$1</a>');
  out = linkHuman(out, "doc-link");
  return out;
}

export function mdToHtml(md, resolveImage) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const intro = [];
  const sections = [];
  let current = null;
  let title = "";
  let i = 0;

  const push = (html) => {
    if (current) current.blocks.push(html);
    else intro.push(html);
  };

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      current = { id: slug(text), title: text, blocks: [] };
      sections.push(current);
      i++;
      continue;
    }
    if (line.startsWith("# ")) {
      if (!title) title = line.slice(2).trim();
      i++;
      continue;
    }
    if (line.trim() === "---") {
      i++;
      continue;
    }
    const img = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (img) {
      const svg = resolveImage(img[2]);
      push(`<figure class="doc-fig">${svg}<figcaption>${inline(img[1])}</figcaption></figure>`);
      i++;
      continue;
    }
    if (line.startsWith(">")) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        buf.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      push(`<blockquote class="doc-quote">${inline(buf.join(" "))}</blockquote>`);
      continue;
    }
    if (/^[-*] /.test(line)) {
      const buf = [];
      while (i < lines.length && /^[-*] /.test(lines[i])) {
        buf.push(lines[i].slice(2));
        i++;
      }
      push(`<ul class="doc-list">${buf.map((b) => `<li>${inline(b)}</li>`).join("")}</ul>`);
      continue;
    }
    if (/^\d+\. /.test(line)) {
      const buf = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) {
        buf.push(lines[i].replace(/^\d+\. /, ""));
        i++;
      }
      push(`<ol class="doc-list">${buf.map((b) => `<li>${inline(b)}</li>`).join("")}</ol>`);
      continue;
    }
    if (line.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        rows.push(lines[i]);
        i++;
      }
      const cells = (r) =>
        r
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      push(
        `<div class="doc-table-wrap"><table class="doc-table"><thead><tr>${head
          .map((h) => `<th scope="col">${inline(h)}</th>`)
          .join("")}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`
      );
      continue;
    }
    if (line.startsWith("```")) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      push(`<pre>${esc(buf.join("\n"))}</pre>`);
      continue;
    }
    const buf = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,2} |[-*] |\d+\. |>|!\[|```|\|)/.test(lines[i]) &&
      lines[i].trim() !== "---"
    ) {
      buf.push(lines[i].trim());
      i++;
    }
    push(`<p>${inline(buf.join(" "))}</p>`);
  }

  const toc = sections.map((s) => ({ id: s.id, title: s.title }));
  const sectionHtml = sections
    .map((s) => `<section class="doc-section" id="${s.id}"><h2>${inline(s.title)}</h2>${s.blocks.join("\n")}</section>`)
    .join("\n");
  return { title, intro: intro.join("\n"), sections, toc, html: intro.join("\n") + "\n" + sectionHtml };
}
