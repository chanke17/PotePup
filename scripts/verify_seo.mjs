#!/usr/bin/env node
/**
 * PotePup Static SEO + GEO Comprehensive Verification Suite (Zero npm deps)
 *
 * Validates:
 *  - All canonical bilingual HTML pages + 404.html exist
 *  - site/sitemap.xml is valid UTF-8 no-BOM XML with all canonical URLs & 5-tag hreflang clusters
 *  - Exact canonical parity & 100% bidirectional 5-tag hreflang symmetry across HTML & sitemap
 *  - Valid JSON-LD on every page with Organization sameAs & ZERO aggregateRating/reviewCount
 *  - Every <img> has alt, width, height; NO loading="lazy" on sponsor QR or hero images
 *  - 0 orphan pages (reachability graph from / and /en/)
 *  - 0 broken internal href/src links against deployed Pages layout
 *  - robots.txt crawler policy, .well-known/security.txt, IndexNow key .txt, synced llms*.txt
 *  - 0 hits on the 6 banned copyright tokens, /Users/ paths, or personal emails
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BASE_URL, BASE_PATH, INDEXNOW_KEY, LASTMOD, PILLAR_SLUGS, ICP_NUMBER, ICP_URL } from "./build_seo_pages.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SITE_DIR = path.join(REPO_ROOT, "site");

const errors = [];
const warnings = [];
function fail(msg) { errors.push(msg); }
function warn(msg) { warnings.push(msg); }

const EXPECTED_HREFLANGS = ["zh", "zh-CN", "zh-Hans", "en", "x-default"];

// 1. Enumerate expected bilingual pages
const PAGE_PAIRS = [
  { key: "home", zhRel: "index.html", enRel: "en/index.html", zhUrl: `${BASE_URL}/`, enUrl: `${BASE_URL}/en/` },
  ...PILLAR_SLUGS.map((p) => ({
    key: p.slug,
    zhRel: `${p.slug}/index.html`,
    enRel: `en/${p.slug}/index.html`,
    zhUrl: `${BASE_URL}/${p.slug}/`,
    enUrl: `${BASE_URL}/en/${p.slug}/`
  }))
];

const ALL_BILINGUAL_PAGES = PAGE_PAIRS.flatMap((pair) => [
  { lang: "zh", rel: pair.zhRel, url: pair.zhUrl, pair },
  { lang: "en", rel: pair.enRel, url: pair.enUrl, pair }
]);

// 2. Verify sitemap.xml (UTF-8 no-BOM + Python ElementTree strict XML parse)
const sitemapPath = path.join(SITE_DIR, "sitemap.xml");
if (!fs.existsSync(sitemapPath)) {
  fail("Missing site/sitemap.xml");
} else {
  const rawBuf = fs.readFileSync(sitemapPath);
  if (rawBuf.length >= 3 && rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf) {
    fail("site/sitemap.xml contains a UTF-8 BOM (must be UTF-8 no-BOM)");
  }
  try {
    const parsedJson = execFileSync("python3", [
      "-c",
      `
import json, sys, xml.etree.ElementTree as ET
tree = ET.parse(sys.argv[1])
root = tree.getroot()
ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9", "xhtml": "http://www.w3.org/1999/xhtml"}
out = []
for u in root.findall("sm:url", ns):
    loc = u.findtext("sm:loc", default="", namespaces=ns)
    lastmod = u.findtext("sm:lastmod", default="", namespaces=ns)
    prio = u.findtext("sm:priority", default="", namespaces=ns)
    links = {l.attrib.get("hreflang"): l.attrib.get("href") for l in u.findall("xhtml:link", ns)}
    out.append({"loc": loc, "lastmod": lastmod, "priority": prio, "links": links})
print(json.dumps(out))
`,
      sitemapPath
    ], { encoding: "utf8" });

    const smUrls = JSON.parse(parsedJson);
    const smMap = new Map(smUrls.map((u) => [u.loc, u]));
    const expectedSitemapLocs = [
      ...ALL_BILINGUAL_PAGES.map((p) => p.url),
      `${BASE_URL}/workshop/`
    ];

    if (smUrls.length !== expectedSitemapLocs.length) {
      fail(`sitemap.xml URL count mismatch: got ${smUrls.length}, expected ${expectedSitemapLocs.length}`);
    }
    for (const loc of expectedSitemapLocs) {
      if (!smMap.has(loc)) {
        fail(`sitemap.xml missing expected canonical URL: ${loc}`);
      } else if (smMap.get(loc).lastmod !== LASTMOD) {
        fail(`sitemap.xml lastmod mismatch for ${loc}: got ${smMap.get(loc).lastmod}, expected ${LASTMOD}`);
      }
    }
    for (const page of ALL_BILINGUAL_PAGES) {
      const entry = smMap.get(page.url);
      if (!entry) continue;
      for (const hl of EXPECTED_HREFLANGS) {
        const expectedHref = hl === "en" ? page.pair.enUrl : page.pair.zhUrl;
        if (entry.links[hl] !== expectedHref) {
          fail(`sitemap.xml hreflang=${hl} mismatch on ${page.url}: got ${entry.links[hl]}, expected ${expectedHref}`);
        }
      }
    }
  } catch (err) {
    fail(`site/sitemap.xml XML parse error: ${err.message}`);
  }
}

// 3. Helper to resolve deployed Pages targets
function resolveDeployedTarget(pageRel, rawUrl) {
  const clean = rawUrl.split("#")[0].split("?")[0];
  if (!clean) return { ok: true, internalUrl: null };

  // Handle root-absolute paths (used by 404.html)
  let relFromRoot = null;
  if (BASE_PATH && clean.startsWith(`${BASE_PATH}/`)) {
    relFromRoot = clean.slice(`${BASE_PATH}/`.length);
  } else if (BASE_PATH && clean === BASE_PATH) {
    relFromRoot = "";
  } else if (clean.startsWith("/")) {
    relFromRoot = clean.slice(1);
  } else {
    // Special case: site/index.html uses ../workshop/index.html which pages.yml normalizes to ./workshop/index.html
    let adjusted = clean;
    if (pageRel === "index.html" && adjusted.startsWith("../")) {
      adjusted = adjusted.slice(3);
    }
    const pageDir = path.posix.dirname(pageRel);
    relFromRoot = path.posix.normalize(path.posix.join(pageDir === "." ? "" : pageDir, adjusted));
  }

  if (relFromRoot.startsWith("..")) {
    return { ok: false, target: relFromRoot };
  }

  // Check in site/ first, then repo-root directories copied into _pages_dist
  const candidates = [];
  if (relFromRoot === "" || relFromRoot === ".") {
    candidates.push(path.join(SITE_DIR, "index.html"));
  } else {
    candidates.push(path.join(SITE_DIR, relFromRoot));
    candidates.push(path.join(SITE_DIR, relFromRoot, "index.html"));
    const firstSeg = relFromRoot.split("/")[0];
    if (["workshop", "app", "examples", "docs", "assets"].includes(firstSeg)) {
      candidates.push(path.join(REPO_ROOT, relFromRoot));
      candidates.push(path.join(REPO_ROOT, relFromRoot, "index.html"));
    }
  }

  const found = candidates.some((c) => fs.existsSync(c));
  let internalUrl = null;
  if (found) {
    let norm = relFromRoot.replace(/\/index\.html$/, "/").replace(/^index\.html$/, "");
    if (norm && !norm.endsWith("/") && !path.posix.extname(norm)) norm += "/";
    internalUrl = `${BASE_URL}/${norm}`;
  }
  return { ok: found, target: relFromRoot, internalUrl };
}

// 4. Validate all 20 bilingual HTML pages + 404.html
const adjacency = new Map();
let totalJsonLdBlocks = 0;
let totalLinksChecked = 0;

for (const page of ALL_BILINGUAL_PAGES) {
  const fullPath = path.join(SITE_DIR, page.rel);
  if (!fs.existsSync(fullPath)) {
    fail(`Missing generated page: site/${page.rel}`);
    continue;
  }
  const html = fs.readFileSync(fullPath, "utf8");

  // Title & meta description
  const titleM = html.match(/<title>([^<]+)<\/title>/i);
  if (!titleM || !titleM[1].trim()) fail(`${page.rel}: missing <title>`);
  if (!/<meta\s+name="description"\s+content="[^"]{30,}"/i.test(html)) {
    fail(`${page.rel}: missing or short meta description`);
  }

  // Canonical
  const canonM = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
  if (!canonM || canonM[1] !== page.url) {
    fail(`${page.rel}: canonical mismatch (got ${canonM ? canonM[1] : "none"}, expected ${page.url})`);
  }

  // 5-tag hreflang
  const hlMatches = [...html.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"/gi)];
  const hlMap = new Map(hlMatches.map((m) => [m[1], m[2]]));
  for (const hl of EXPECTED_HREFLANGS) {
    const expectedHref = hl === "en" ? page.pair.enUrl : page.pair.zhUrl;
    if (hlMap.get(hl) !== expectedHref) {
      fail(`${page.rel}: hreflang=${hl} mismatch (got ${hlMap.get(hl)}, expected ${expectedHref})`);
    }
  }
  if (hlMatches.length !== 5) {
    fail(`${page.rel}: expected exactly 5 hreflang tags, got ${hlMatches.length}`);
  }

  // OG + Twitter card
  if (!html.includes('property="og:image"') || !html.includes('name="twitter:card"')) {
    fail(`${page.rel}: missing OpenGraph or Twitter card tags`);
  }

  // ICP filing footer verification
  if (!html.includes(ICP_NUMBER) || !html.includes(ICP_URL)) {
    fail(`${page.rel}: missing ICP filing link (${ICP_NUMBER} -> ${ICP_URL})`);
  }

  // JSON-LD validation
  const ldMatches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  if (ldMatches.length === 0) {
    fail(`${page.rel}: missing JSON-LD script`);
  }
  let hasOrg = false;
  let hasSoftware = false;
  for (const m of ldMatches) {
    totalJsonLdBlocks++;
    const rawJson = m[1].trim();
    if (/aggregateRating|reviewCount/i.test(rawJson)) {
      fail(`${page.rel}: FORBIDDEN fake rating token (aggregateRating/reviewCount) found in JSON-LD`);
    }
    try {
      const parsed = JSON.parse(rawJson);
      const nodes = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
      for (const n of nodes) {
        if (n["@type"] === "Organization") {
          hasOrg = true;
          if (!Array.isArray(n.sameAs) || n.sameAs.length < 2) {
            fail(`${page.rel}: Organization JSON-LD missing verified sameAs array`);
          }
        }
        if (n["@type"] === "SoftwareApplication") hasSoftware = true;
      }
    } catch (err) {
      fail(`${page.rel}: invalid JSON-LD syntax: ${err.message}`);
    }
  }
  if (!hasOrg) fail(`${page.rel}: JSON-LD missing Organization node`);
  if (!hasSoftware) fail(`${page.rel}: JSON-LD missing SoftwareApplication node`);

  // Validate <img> attributes
  const imgMatches = [...html.matchAll(/<img\b([^>]+)>/gi)];
  for (const m of imgMatches) {
    const attrs = m[1];
    const isDecorative = /aria-hidden="true"/i.test(attrs);
    if (!/\balt="[^"]*"/i.test(attrs)) {
      fail(`${page.rel}: <img> missing alt attribute: <img${attrs}>`);
    } else if (!isDecorative && /\balt=""/i.test(attrs)) {
      fail(`${page.rel}: non-decorative <img> has empty alt`);
    }
    if (!isDecorative && (!/\bwidth="\d+"/i.test(attrs) || !/\bheight="\d+"/i.test(attrs))) {
      fail(`${page.rel}: <img> missing explicit width/height: <img${attrs}>`);
    }
    if (/sponsor-qr\.png/i.test(attrs) && /loading="lazy"/i.test(attrs)) {
      fail(`${page.rel}: sponsor QR <img> must NOT have loading="lazy"`);
    }
    if (/og-card\.png|hero-plate\.webp/i.test(attrs) && /loading="lazy"/i.test(attrs)) {
      fail(`${page.rel}: above-the-fold hero <img> must NOT have loading="lazy"`);
    }
  }

  // Validate internal href/src links & build crawl graph
  const outLinks = new Set();
  const attrMatches = [...html.matchAll(/\b(?:href|src)="([^"]+)"/gi)];
  for (const m of attrMatches) {
    const raw = m[1].trim();
    if (!raw || raw.startsWith("#") || raw.startsWith("http://") || raw.startsWith("https://") ||
        raw.startsWith("data:") || raw.startsWith("mailto:") || raw.startsWith("javascript:") || raw.startsWith("blob:")) {
      continue;
    }
    totalLinksChecked++;
    const res = resolveDeployedTarget(page.rel, raw);
    if (!res.ok) {
      fail(`${page.rel}: broken local link/asset "${raw}" (resolved: ${res.target})`);
    } else if (res.internalUrl) {
      outLinks.add(res.internalUrl);
    }
  }
  adjacency.set(page.url, outLinks);
}

// Validate 404.html
const p404 = path.join(SITE_DIR, "404.html");
if (!fs.existsSync(p404)) {
  fail("Missing site/404.html");
} else {
  const html404 = fs.readFileSync(p404, "utf8");
  if (!/<meta\s+name="robots"\s+content="noindex,\s*follow"/i.test(html404)) {
    fail("site/404.html must contain <meta name=\"robots\" content=\"noindex, follow\">");
  }
  for (const m of html404.matchAll(/\b(?:href|src)="([^"]+)"/gi)) {
    const raw = m[1].trim();
    if (!raw || raw.startsWith("#") || raw.startsWith("http")) continue;
    const res = resolveDeployedTarget("404.html", raw);
    if (!res.ok) fail(`404.html: broken link "${raw}"`);
  }
}

// 5. Orphan page reachability check from /
const visited = new Set();
const queue = [`${BASE_URL}/`];
visited.add(`${BASE_URL}/`);
while (queue.length > 0) {
  const cur = queue.shift();
  const nexts = adjacency.get(cur);
  if (!nexts) continue;
  for (const nxt of nexts) {
    if (!visited.has(nxt)) {
      visited.add(nxt);
      queue.push(nxt);
    }
  }
}
for (const page of ALL_BILINGUAL_PAGES) {
  if (!visited.has(page.url)) {
    fail(`Orphan page detected (unreachable from /): ${page.url}`);
  }
}
if (!visited.has(`${BASE_URL}/workshop/`)) {
  fail(`Workshop unreachable from /`);
}

// 6. Verify robots.txt, .well-known/security.txt, IndexNow key .txt, and synced llms*.txt
const robotsPath = path.join(SITE_DIR, "robots.txt");
if (!fs.existsSync(robotsPath)) {
  fail("Missing site/robots.txt");
} else {
  const robots = fs.readFileSync(robotsPath, "utf8");
  for (const bot of [
    "Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "GPTBot",
    "PerplexityBot", "DeepSeekBot", "Bytespider", "Google-Extended",
    "Applebot", "Applebot-Extended", "Baiduspider"
  ]) {
    if (!new RegExp(`User-agent:\\s*${bot}\\s*\\nAllow:\\s*/`, "m").test(robots)) {
      fail(`site/robots.txt missing Allow rule for ${bot}`);
    }
  }
  for (const blocked of ["ClaudeBot", "Claude-Web", "Claude-User", "Claude-SearchBot", "anthropic-ai"]) {
    if (!new RegExp(`User-agent:\\s*${blocked}\\s*\\nDisallow:\\s*/`, "m").test(robots)) {
      fail(`site/robots.txt missing Disallow rule for ${blocked}`);
    }
  }
  if (!robots.includes(`Sitemap: ${BASE_URL}/sitemap.xml`)) {
    fail("site/robots.txt missing canonical Sitemap directive");
  }
  if (!robots.includes("llms.txt") || !robots.includes("llms-full.txt")) {
    fail("site/robots.txt missing llms.txt / llms-full.txt comments");
  }
}

const secTxtPath = path.join(SITE_DIR, ".well-known", "security.txt");
if (!fs.existsSync(secTxtPath)) {
  fail("Missing site/.well-known/security.txt");
} else {
  const secTxt = fs.readFileSync(secTxtPath, "utf8");
  if (!secTxt.includes("https://github.com/chanke17/PotePup/security/advisories")) {
    fail("site/.well-known/security.txt missing GitHub Security Advisories contact");
  }
}

const keyPath = path.join(SITE_DIR, `${INDEXNOW_KEY}.txt`);
if (!fs.existsSync(keyPath)) {
  fail(`Missing IndexNow key file: site/${INDEXNOW_KEY}.txt`);
} else if (fs.readFileSync(keyPath, "utf8").trim() !== INDEXNOW_KEY) {
  fail(`IndexNow key file content mismatch`);
}

for (const fname of ["llms.txt", "llms-full.txt"]) {
  const rootF = path.join(REPO_ROOT, fname);
  const siteF = path.join(SITE_DIR, fname);
  if (!fs.existsSync(rootF) || !fs.existsSync(siteF)) {
    fail(`Missing ${fname} at repo root or site/`);
  } else {
    const a = fs.readFileSync(rootF, "utf8");
    const b = fs.readFileSync(siteF, "utf8");
    if (a !== b) fail(`${fname} is NOT byte-identical between repo root and site/`);
    if (!a.includes("e4c0abaee16d24fac5e0dda24c079264136bd9c99499ba9a150a53532ea09d77")) {
      fail(`${fname} missing verified v0.2.0 macOS DMG SHA-256 checksum`);
    }
  }
}

// 7. Scan for 6 banned copyright tokens, /Users/ PII paths, and personal email leaks
const BANNED_RE = new RegExp(
  [
    "source" + "_original",
    "dog" + "_svg",
    "dog" + "_assets",
    "8906" + "294",
    "png" + "tree",
    "588" + "ku",
    "/Users/" + "chanke",
    "[a-zA-Z0-9._%+-]+@(?:gmail|qq|163|126|outlook|hotmail|icloud)\\.[a-z]{2,}"
  ].join("|"),
  "i"
);

function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "vendor") continue;
      walkFiles(full, out);
    } else if (/\.(html|xml|txt|mjs|json|css)$/i.test(ent.name)) {
      out.push(full);
    }
  }
  return out;
}

const scanTargets = [
  ...walkFiles(SITE_DIR),
  path.join(REPO_ROOT, "llms.txt"),
  path.join(REPO_ROOT, "llms-full.txt"),
  path.join(REPO_ROOT, "scripts", "build_seo_pages.mjs"),
  path.join(REPO_ROOT, "scripts", "ping_indexnow.mjs")
];

for (const f of scanTargets) {
  if (!fs.existsSync(f)) continue;
  const txt = fs.readFileSync(f, "utf8");
  const hit = txt.match(BANNED_RE);
  if (hit) {
    fail(`Banned token or PII detected in ${path.relative(REPO_ROOT, f)}: "${hit[0]}"`);
  }
}

// Summary output
if (warnings.length) {
  for (const w of warnings) console.warn(`[WARN] ${w}`);
}
if (errors.length) {
  console.error(`\n[verify_seo] FAILED with ${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`[verify_seo] PASS — ${ALL_BILINGUAL_PAGES.length} bilingual pages + 404.html + ${ALL_BILINGUAL_PAGES.length + 1} sitemap URLs verified`);
console.log(`  - JSON-LD blocks validated: ${totalJsonLdBlocks} (0 aggregateRating)`);
console.log(`  - Internal links/assets checked: ${totalLinksChecked} (0 broken, 0 orphan pages)`);
console.log(`  - 5-tag hreflang symmetry: 100% | robots.txt + security.txt + IndexNow + llms*.txt synced | 0 banned tokens/PII`);
