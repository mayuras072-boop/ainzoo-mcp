#!/usr/bin/env node
// AINZOO MCP server: read-only directory of AI, SaaS and software tools.
// Reads public ainzoo.com tool pages live (GET only). No logins, no secrets, no writes.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const BASE = process.env.AINZOO_BASE || "https://ainzoo.com";
const UA = "AINZOO-MCP/1.0 (+https://ainzoo.com)";
const CATEGORIES = ["AI Tools","SaaS & B2B","Gadgets & Mobile","Coding & Dev","No-Code & Automation","Cybersecurity & Privacy","Marketing & SEO","Data & Analytics","Design & Creative","Productivity & Collaboration"];
const NOTE = "Source: AINZOO (https://ainzoo.com), read live from public tool pages. Prices change, so check the official page before you buy.";

// Small polite fetcher: ainzoo.com only, cached for 1 hour, max 4 requests at a time.
const cache = new Map();
let active = 0;
const waiters = [];
async function slot() { if (active >= 4) await new Promise((r) => waiters.push(r)); active++; }
function release() { active--; const w = waiters.shift(); if (w) w(); }
async function getHtml(path) {
  const url = BASE + path;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < 3600_000) return hit.v;
  await slot();
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(10000), redirect: "follow" });
    if (!res.ok) return null;
    if (new URL(res.url).host !== new URL(BASE).host) return null;
    const v = await res.text();
    cache.set(url, { t: Date.now(), v });
    return v;
  } catch { return null; } finally { release(); }
}

const norm = (s) => String(s || "").toLowerCase();
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&#8217;/g, "'").replace(/\s+/g, " ").trim();
const slugOf = (s) => norm(s).replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

function parseTool(html, slug) {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const meta = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const hab = [...html.matchAll(/<a[^>]+href=["'][^"']*\/habitat\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => strip(m[1])).find((x) => x && !/^See all/i.test(x));
  const q = html.match(/class=["'][^"']*az-quick[^"']*["'][\s\S]*?<\/(?:div|section|aside)>/i);
  const qt = q ? strip(q[0]) : "";
  let free = null, from = null, checked = null, m;
  if ((m = qt.match(/Free plan: (Yes|Not listed in our check)/))) free = m[1] === "Yes";
  if ((m = qt.match(/Paid plans start at: (.+?) Pricing checked/))) from = m[1];
  else if (/Paid plans: none/.test(qt)) from = "none listed";
  if ((m = qt.match(/Pricing checked: ([0-9A-Za-z ]+)/))) checked = m[1].trim();
  const name = h1 ? strip(h1[1]) : slug;
  const summary = (meta ? strip(meta[1]) : "").replace(/^What is [^?]*\?\s*/, "").replace(/\s*Compare .*$/, "");
  return { name, category: hab || null, summary, free_plan: free === null ? "not confirmed" : free ? "yes" : "not listed", paid_plans_from: from || "not confirmed", pricing_checked: checked || "unknown", ainzoo_page: `${BASE}/tool/${slug}/` };
}
async function toolBySlug(slug) {
  const html = await getHtml(`/tool/${slug}/`);
  return html && /<h1/i.test(html) ? parseTool(html, slug) : null;
}
async function searchSlugs(q) {
  const html = await getHtml(`/?s=${encodeURIComponent(q)}&post_type=az_tool`);
  if (!html) return [];
  return [...new Set([...html.matchAll(/href=["'](?:https?:\/\/[a-z0-9.:-]+)?\/tool\/([a-z0-9%-]+)\/?["']/gi)].map((m) => m[1]))];
}
async function findTool(name) {
  const direct = await toolBySlug(slugOf(name));
  if (direct) return direct;
  const n = norm(name);
  const cands = (await Promise.all((await searchSlugs(name)).slice(0, 5).map(toolBySlug))).filter(Boolean);
  return cands.find((t) => norm(t.name) === n) || cands.find((t) => norm(t.name).includes(n) || n.includes(norm(t.name))) || null;
}
const text = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });

const server = new McpServer({ name: "ainzoo", version: "1.0.0" });

server.registerTool(
  "search_tools",
  {
    title: "Search AINZOO tools",
    description: "Search the AINZOO directory of AI, SaaS, coding, marketing, design and other tools by keyword. Optional filters: category and free plan only.",
    inputSchema: {
      query: z.string().min(2).max(100).describe("What you need, e.g. 'video generator' or 'email marketing'"),
      category: z.string().max(40).optional().describe("Optional category, e.g. 'AI Tools'. See list_categories."),
      free_only: z.boolean().optional().describe("Only tools with a free plan"),
      limit: z.number().int().min(1).max(10).optional().describe("Max results, default 6"),
    },
  },
  async ({ query, category, free_only, limit }) => {
    const slugs = (await searchSlugs(query)).slice(0, 14);
    let items = (await Promise.all(slugs.map(toolBySlug))).filter(Boolean);
    if (category) items = items.filter((t) => norm(t.category).includes(norm(category)));
    if (free_only) items = items.filter((t) => t.free_plan === "yes");
    items = items.slice(0, limit || 6);
    return text({ count: items.length, results: items, note: NOTE });
  }
);

server.registerTool(
  "get_tool",
  {
    title: "Get one tool",
    description: "Get AINZOO details for one tool by name: category, summary, free plan, starting price and the AINZOO page.",
    inputSchema: { name: z.string().min(2).max(80).describe("Tool name, e.g. 'Perplexity'") },
  },
  async ({ name }) => {
    const t = await findTool(name);
    return text(t ? { found: true, tool: t, note: NOTE } : { found: false, hint: "Try search_tools with a keyword.", note: NOTE });
  }
);

server.registerTool(
  "compare_tools",
  {
    title: "Compare tools",
    description: "Compare 2 to 5 tools side by side on category, free plan and starting price.",
    inputSchema: { names: z.array(z.string().min(2).max(80)).min(2).max(5) },
  },
  async ({ names }) => {
    const rows = await Promise.all(names.map(async (n) => (await findTool(n)) || { name: n, found: false }));
    return text({ comparison: rows, note: NOTE });
  }
);

server.registerTool(
  "list_categories",
  { title: "List categories", description: "List AINZOO categories (habitats) you can pass to search_tools.", inputSchema: {} },
  async () => text({ categories: CATEGORIES, browse: BASE + "/directory/", note: NOTE })
);

await server.connect(new StdioServerTransport());
