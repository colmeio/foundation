import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const tokens = readFileSync(join(root, "src/design/tokens.css"), "utf8");

function walk(d, out = []) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".css")) out.push(p);
  }
  return out;
}

const hex = (name) => {
  const m = new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(tokens);
  if (!m) throw new Error(`token --${name} missing or not 6-digit hex`);
  return m[1];
};

const lum = (h) => {
  const n = parseInt(h.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const cr = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

let pass = 0;
let fail = 0;
const check = (label, ok) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}`);
};

for (const name of ["paper", "paper-raised", "paper-dim", "hairline", "ink", "ink-soft", "ink-faint", "ember", "tide", "moss", "nebula", "coral", "cobalt"]) {
  check(`token --${name} is 6-digit hex`, /^#[0-9a-f]{6}$/.test(hex(name)));
}

const paper = hex("paper");
const raised = hex("paper-raised");
check("ink on paper >= 7", cr(hex("ink"), paper) >= 7);
check("ink-soft on paper >= 4.5", cr(hex("ink-soft"), paper) >= 4.5);
check("ink-faint on paper >= 4.5", cr(hex("ink-faint"), paper) >= 4.5);
check("ink-faint on raised >= 4.5", cr(hex("ink-faint"), raised) >= 4.5);
for (const a of ["ember", "tide", "moss", "nebula", "coral", "cobalt"]) {
  check(`${a}-ink on paper >= 4.5`, cr(hex(`${a}-ink`), paper) >= 4.5);
  check(`${a}-ink on ${a}-soft >= 4.5`, cr(hex(`${a}-ink`), hex(`${a}-soft`)) >= 4.5);
}

const [r, g, b] = [16, 8, 0].map((s) => parseInt(paper.slice(1, 7), 16) >> s & 255);
check("paper is cool (blue >= red), no brown cast", b >= r);

check("display font is Syne", /--font-display: "Syne Variable"/.test(tokens));
check("body font is Spinnaker", /--font-body: "Spinnaker"/.test(tokens));
check("font-synthesis disabled (Spinnaker is single-weight)", /font-synthesis: none/.test(tokens));

const globalVoices = readFileSync(join(root, "src/design/shell.css"), "utf8");
check("global voice rule covers h1-h4, button, output, b, strong", /h1,\nh2,\nh3,\nh4,\nbutton,\noutput,\nb,\nstrong \{\n  font-family: var\(--font-display\);/.test(globalVoices));

for (const file of walk(join(root, "src"))) {
  const css = readFileSync(file, "utf8");
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const sel = m[1].trim().replace(/\s+/g, " ");
    const body = m[2];
    const shorthand = /(^|[^-])font\s*:/.test(body) && !/font-family/.test(body);
    if ((!/font-weight/.test(body) && !shorthand) || /font-family/.test(body)) continue;
    const voices = /^(h[1-4]|button|output|b|strong)$/;
    const covered = sel.split(",").every((s) => voices.test((s.trim().split(/[ >+~]/).pop().match(/[a-z][a-z0-9]*$/i) || [""])[0]));
    check(`${file.slice(root.length)} :: ${sel} carries a display font${shorthand ? " (font shorthand resets family)" : ""}`, covered && !shorthand);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
