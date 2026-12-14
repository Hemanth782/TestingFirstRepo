import { cleanUrl, parseLabeledLine, section } from "../../adapters/github/issue-body.js";
import { LOGIN } from "./review.js";

export interface Correction {
  body: string;
  changes: string[];
}

const SCHEME = /^https?:\/\//i;
const HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i;
const CRITERION = /^(?:[-*]\s+|\d+[.)]\s+|AC\s*-?\s*\d+\s*[|:.)-]\s*)\S/i;
const APP_LINE = /^[-*]\s*(Name|URL|Scenario)\s*:[ \t]*(.*?)\s*$/i;
const USER_LINE = /^(\s*)(?:user\s*name|email)\s*:[ \t]*\S/i;
const PASSWORD_LINE = /^\s*(?:password|pwd)\s*:/i;
const LOOSE_APP = /^(Name|URL|Scenario)\s*:[ \t]*(.*?)\s*$/i;
const LOOSE_CRITERION = /^AC\s*-?\s*\d+\s*[|:.)-]\s*(\S.*)$/i;
const SIGN_IN_AT = /\b(sign(?:s|ed)?[- ]?in|log(?:s|ged)?[- ]?in)\s+at\s+(?=(?:using|with)\b)/i;

export const PASSWORD_PLACEHOLDER = "Password: from the CI secret";

// Moves unheaded "Name:/URL:" lines and "AC 1." lines under the headings the workflow reads.
function structureLooseLines(body: string, eol: string, url: string | undefined, changes: string[]): string {
  const hasApp = /^##\s*Application\b/im.test(body);
  const hasCriteria = /^##\s*Acceptance criteria\b/im.test(body);
  const app = new Map<string, string>();
  const criteria: string[] = [];
  const rest: string[] = [];
  let criteriaAt = -1;

  for (const line of body.split(/\r?\n/)) {
    const text = line.trim();
    const appMatch = hasApp ? null : text.match(LOOSE_APP);
    const criterionMatch = hasCriteria ? null : text.match(LOOSE_CRITERION);
    if (appMatch) {
      app.set(appMatch[1].toLowerCase() === "url" ? "URL" : appMatch[1][0].toUpperCase() + appMatch[1].slice(1).toLowerCase(), appMatch[2]);
    } else if (criterionMatch) {
      if (criteriaAt === -1) criteriaAt = rest.length;
      criteria.push(criterionMatch[1].trim());
    } else {
      rest.push(line);
    }
  }

  if (criteria.length > 0) {
    rest.splice(criteriaAt, 0, "## Acceptance criteria", "", ...criteria.map((c) => `- ${c}`), "");
    changes.push(`Moved ${criteria.length} loose "AC n." line(s) under "## Acceptance criteria" as bullets.`);
  }

  if (!hasApp && (app.size > 0 || url)) {
    if (url && !app.get("URL")) {
      app.set("URL", url);
      changes.push(`Application URL was empty. Set to "${url}".`);
    }
    const lines = [...app].filter(([, value]) => value).map(([label, value]) => `- ${label}: ${value}`);
    while (rest.length > 0 && !rest[rest.length - 1].trim()) rest.pop();
    rest.push("", "## Application", ...lines, "");
    changes.push("Moved loose Name/URL/Scenario lines under \"## Application\".");
  }

  if (changes.length === 0) return body;
  return rest.join(eol).replace(/(?:\r?\n){3,}/g, eol + eol);
}

export function normalizeUrl(value: string): string | undefined {
  let url = cleanUrl(value).replace(/[.,;]+$/, "");
  if (!SCHEME.test(url) && HOST.test(url)) url = `https://${url}`;
  return SCHEME.test(url) && !/\s/.test(url) ? url : undefined;
}

// Applies only fixes that need no guessing. Anything else stays as a review finding.
// `url` fills an empty Application URL; the caller has already validated it.
export function correctIssueBody(original: string, options: { url?: string } = {}): Correction {
  const eol = original.includes("\r\n") ? "\r\n" : "\n";
  const changes: string[] = [];
  const body = structureLooseLines(original, eol, options.url, changes);
  const appUrl = normalizeUrl(parseLabeledLine(section(body, "Application"), "URL") ?? "");

  let area = "";
  let criterion = 0;
  const out = body.split(/\r?\n/).map((line) => {
    const heading = line.match(/^##\s*(.+?)\s*$/);
    if (heading) {
      area = heading[1].toLowerCase();
      return line;
    }

    if (area === "application") {
      const match = line.match(APP_LINE);
      if (!match) return line;
      const label = match[1].toLowerCase() === "url" ? "URL" : match[1][0].toUpperCase() + match[1].slice(1).toLowerCase();
      if (!match[2]) {
        if (label !== "URL" || !options.url) return line;
        changes.push(`Application URL was empty. Set to "${options.url}".`);
        return `- URL: ${options.url}`;
      }
      const value = label === "URL" ? (normalizeUrl(match[2]) ?? match[2]) : match[2];
      const next = `- ${label}: ${value}`;
      if (next !== line) {
        changes.push(label === "URL" ? `Application URL "${match[2]}" corrected to "${value}".` : `Application ${label} tidied.`);
      }
      return next;
    }

    if (area === "acceptance criteria" && CRITERION.test(line.trim())) {
      criterion += 1;
      const id = line.trim().match(/^AC\s*-?\s*(\d+)/i)?.[1];
      const name = id ? `AC${id}` : `Criterion ${criterion}`;
      let next = line.trim().replace(/\s{2,}/g, " ");
      if (appUrl && SIGN_IN_AT.test(next)) {
        next = next.replace(SIGN_IN_AT, `$1 at ${appUrl} `);
        changes.push(`${name}: added the application URL after "sign in at".`);
      }
      if (!/[.!?"”')]$/.test(next)) {
        next += ".";
        changes.push(`${name}: added the closing full stop.`);
      }
      return next;
    }
    return line;
  });

  const userAt = out.findIndex((l) => USER_LINE.test(l));
  const combined = /\S+@\S+\.\S+\/\S+/.test(body);
  if (userAt !== -1 && LOGIN.test(body) && !combined && !out.some((l) => PASSWORD_LINE.test(l))) {
    const indent = out[userAt].match(USER_LINE)?.[1] ?? "";
    out.splice(userAt + 1, 0, `${indent}${PASSWORD_PLACEHOLDER}`);
    changes.push(`Test data: added "${PASSWORD_PLACEHOLDER}" so the password is not left blank. Keep the real value in a CI secret.`);
  }

  return { body: out.join(eol), changes };
}
