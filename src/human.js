export const HUMAN_URL = "https://colmeio.github.io/";
export const HUMAN_NAME = "Daniel Colmenares";

export const linkHuman = (escaped, cls = "human-link") =>
  escaped.replace(/\bDaniel\b/g, `<a class="${cls}" href="${HUMAN_URL}" rel="noopener">Daniel</a>`);
