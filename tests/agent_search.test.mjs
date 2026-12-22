import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { handleMcpRequest, runUnifiedAgentSearch } from '../src/agent_interop.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeAssetBackedEnv() {
  const emptyDo = {
    getByName() {
      return {
        async getEventsPage() {
          return { events: [] };
        },
        async getStatus() {
          return { active: false, total_events: 0 };
        },
      };
    },
  };
  return {
    CORPUS_R2: {
      async get() {
        return null;
      },
    },
    ASSETS: {
      async fetch(req) {
        const u = new URL(typeof req === 'string' ? req : req.url);
        const rel = u.pathname.replace(/^\/+/, '');
        const full = path.join(ROOT, 'public', rel);
        if (!fs.existsSync(full)) return new Response('not found', { status: 404 });
        const buf = fs.readFileSync(full);
        const ct = full.endsWith('.json')
          ? 'application/json; charset=utf-8'
          : full.endsWith('.jsonl')
            ? 'application/x-ndjson; charset=utf-8'
            : 'application/octet-stream';
        return new Response(buf, { status: 200, headers: { 'Content-Type': ct } });
      },
    },
    LIVE_TRACE: emptyDo,
    TELEMETRY_HUB: emptyDo,
  };
}

const TARGET_QUERIES = [
  { q: 'photon sphere', expectRe: /photon\s*sphere|schwarzschild/i },
  { q: 'Bell inequality', expectRe: /\bbell\b|chsh|hensen/i },
  { q: 'grand unified theory', expectRe: /grand\s*unif|unification|\bgut\b|su\(5\)|so\(10\)|\be8\b/i },
  { q: 'consciousness', expectRe: /awareness|aware|conscious|chiang|globalworkspace/i },
  { q: 'is dark energy evolving', expectRe: /dark\s*energy|cosmolog|desi|friedmann|cpl|w0|wa/i },
  { q: 'heat cost of erasing a bit', expectRe: /landauer|erasur|k_b|dissipat|entropy/i },
  { q: 'does information have weight', expectRe: /bekenstein|landauer|holograph|black\s*hole|information.*thermo|mass.*info|info.*mass|erasure/i },
];

const REGRESSION_QUERIES = [
  { q: 'Landauer', expectRe: /landauer/i },
  { q: 'awareness', expectRe: /awareness|aware/i },
  { q: 'quantum darwinism', expectRe: /darwinism/i },
  { q: 'yang mills mass gap', expectRe: /yang[\s_-]*mills|mass\s*gap/i },
];

test('Package 3: all 7 natural-language queries return a relevant result in top 5', async () => {
  const env = makeAssetBackedEnv();
  const req = new Request('https://physproof.thisness.us/.well-known/search');
  for (const { q, expectRe } of TARGET_QUERIES) {
    const res = await runUnifiedAgentSearch(req, env, q, 12);
    const top5 = res.hits.slice(0, 5);
    assert.ok(top5.length > 0, `Query "${q}" returned 0 hits`);
    const hitMatch = top5.some((h) => expectRe.test(`${h.id} ${h.title} ${h.snippet}`));
    assert.ok(
      hitMatch,
      `Query "${q}" top-5 had no relevant match for ${expectRe}:\n${top5.map((h, i) => `  ${i + 1}. [${h.layer}] ${h.title} (${h.score})`).join('\n')}`
    );
  }
});

test('Package 3: 4 regression queries continue returning relevant results in top 5', async () => {
  const env = makeAssetBackedEnv();
  const req = new Request('https://physproof.thisness.us/.well-known/search');
  for (const { q, expectRe } of REGRESSION_QUERIES) {
    const res = await runUnifiedAgentSearch(req, env, q, 12);
    const top5 = res.hits.slice(0, 5);
    assert.ok(top5.length > 0, `Regression query "${q}" returned 0 hits`);
    assert.ok(
      top5.some((h) => expectRe.test(`${h.id} ${h.title} ${h.snippet}`)),
      `Regression query "${q}" top-5 missed ${expectRe}`
    );
  }
});

test('Package 3: MCP tools/call returns invalid-argument error for unknown or missing arguments', async () => {
  const env = makeAssetBackedEnv();
  const callTool = async (name, args) => {
    const req = new Request('https://physproof.thisness.us/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });
    const resp = await handleMcpRequest(req, env);
    return resp.json();
  };

  for (const badArgs of [{ q: 'Landauer' }, {}, { query: '' }, { query: 'Landauer', extra: true }]) {
    const body = await callTool('physproof_search', badArgs);
    const isRpcInvalid = body?.error?.code === -32602;
    const isToolErr = body?.result?.isError === true;
    assert.ok(
      isRpcInvalid || isToolErr,
      `physproof_search(${JSON.stringify(badArgs)}) must return invalid-argument error, got ${JSON.stringify(body)}`
    );
  }
});

test('Package 3: single shared synonym table used by both index_toolbar.js and agent_interop.ts, and WebMCP stays in step', () => {
  const sharedPath = path.join(ROOT, 'public', 'search_concepts.js');
  assert.ok(fs.existsSync(sharedPath), 'public/search_concepts.js must exist as the single shared concept table');
  const toolbarSrc = fs.readFileSync(path.join(ROOT, 'public', 'index_toolbar.js'), 'utf8');
  const agentSrc = fs.readFileSync(path.join(ROOT, 'src', 'agent_interop.ts'), 'utf8');
  const webmcpSrc = fs.readFileSync(path.join(ROOT, 'public', 'webmcp.js'), 'utf8');
  assert.ok(toolbarSrc.includes('search_concepts.js'), 'public/index_toolbar.js must import from search_concepts.js');
  assert.ok(!toolbarSrc.includes("label: 'awareness'"), 'public/index_toolbar.js must not duplicate CONCEPT_CLUSTERS');
  assert.ok(agentSrc.includes('search_concepts.js'), 'src/agent_interop.ts must import from search_concepts.js');
  assert.ok(webmcpSrc.includes('invalid_arguments') || webmcpSrc.includes('Unknown argument'), 'public/webmcp.js must validate arguments too');
});
