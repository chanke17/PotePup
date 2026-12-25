#!/usr/bin/env node
/**
 * PotePup IndexNow Submission Script (Pure Node.js, zero npm deps)
 *
 * Reads site/sitemap.xml, checks HTTP 200 on every live canonical URL + IndexNow key file,
 * then POSTs the full URL batch to https://api.indexnow.org/indexnow.
 *
 * Usage:
 *   node scripts/ping_indexnow.mjs [--dry-run]
 *   (Honors HTTPS_PROXY / HTTP_PROXY automatically via curl transport when set.)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BASE_URL, INDEXNOW_KEY } from "./build_seo_pages.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SITE_DIR = path.join(REPO_ROOT, "site");
const DRY_RUN = process.argv.includes("--dry-run");

const HOST = new URL(BASE_URL).host;
const SITEMAP_URL = `${BASE_URL}/sitemap.xml`;
const KEY_LOCATION = `${BASE_URL}/${INDEXNOW_KEY}.txt`;
const ENDPOINT = "https://api.indexnow.org/indexnow";

function curlStatus(url, userAgent = "PotePup-IndexNow-Verifier/1.0") {
  const args = [
    "-sS",
    "-o", "/dev/null",
    "-w", "%{http_code}",
    "-L",
    "--connect-timeout", "10",
    "--max-time", "20",
    "-A", userAgent,
    url
  ];
  const code = execFileSync("curl", args, { encoding: "utf8", env: process.env }).trim();
  return Number(code);
}

function curlText(url) {
  const args = ["-fsSL", "--connect-timeout", "10", "--max-time", "20", url];
  return execFileSync("curl", args, { encoding: "utf8", env: process.env });
}

function curlPostJson(url, payload) {
  const body = JSON.stringify(payload);
  const args = [
    "-sS",
    "-w", "\n%{http_code}",
    "--connect-timeout", "10",
    "--max-time", "25",
    "-X", "POST",
    "-H", "Content-Type: application/json; charset=utf-8",
    "--data-binary", body,
    url
  ];
  const out = execFileSync("curl", args, { encoding: "utf8", env: process.env });
  const idx = out.lastIndexOf("\n");
  const respBody = idx >= 0 ? out.slice(0, idx).trim() : "";
  const status = Number((idx >= 0 ? out.slice(idx + 1) : out).trim());
  return { status, respBody };
}

function readSitemapUrls() {
  const xml = fs.readFileSync(path.join(SITE_DIR, "sitemap.xml"), "utf8");
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  if (!urls.length) throw new Error("No <loc> URLs found in site/sitemap.xml");
  return urls;
}

function main() {
  const urls = readSitemapUrls();
  console.log(`[ping_indexnow] Host: ${HOST} | Sitemap: ${SITEMAP_URL} (${urls.length} canonical URLs)`);

  // 0. Verify live sitemap.xml
  const sitemapCode = curlStatus(SITEMAP_URL);
  if (sitemapCode !== 200) {
    throw new Error(`Live sitemap check failed at ${SITEMAP_URL}: HTTP ${sitemapCode}`);
  }
  console.log(`[ping_indexnow] Verified live sitemap: ${SITEMAP_URL} (200 OK)`);

  // 1. Verify live key file
  const liveKey = curlText(KEY_LOCATION).trim();
  if (liveKey !== INDEXNOW_KEY) {
    throw new Error(`Live IndexNow key mismatch at ${KEY_LOCATION}: got "${liveKey}"`);
  }
  console.log(`[ping_indexnow] Verified live key file: ${KEY_LOCATION} (200 OK)`);

  // 2. Verify every sitemap URL returns HTTP 200
  const failed = [];
  for (const url of urls) {
    const code = curlStatus(url);
    if (code !== 200) {
      failed.push(`${code} ${url}`);
    }
  }
  if (failed.length) {
    throw new Error(`Live URL HTTP 200 check failed:\n  ${failed.join("\n  ")}`);
  }
  console.log(`[ping_indexnow] Verified HTTP 200 on all ${urls.length}/${urls.length} live sitemap URLs.`);

  const payload = {
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList: urls
  };

  if (DRY_RUN) {
    console.log("[ping_indexnow] --dry-run enabled; skipping POST to IndexNow.");
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  // 3. Submit to IndexNow API
  const { status, respBody } = curlPostJson(ENDPOINT, payload);
  console.log(`[ping_indexnow] IndexNow POST ${ENDPOINT} -> HTTP ${status}${respBody ? ` (${respBody})` : ""}`);
  if (status !== 200 && status !== 202) {
    throw new Error(`IndexNow rejected submission with HTTP ${status}: ${respBody}`);
  }
  console.log(`[ping_indexnow] SUCCESS — Submitted ${urls.length} URLs to IndexNow (HTTP ${status}).`);
}

main();
