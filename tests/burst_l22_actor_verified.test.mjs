import assert from 'node:assert/strict';
import test from 'node:test';

import { classifyTelemetryActorFallback } from '../src/actor_classify.ts';

test('a Signature-Agent header alone never marks an agent as verified', () => {
  const r = classifyTelemetryActorFallback({ ua: 'x', signature_agent: 'https://chatgpt.com', has_web_bot_auth: true });
  assert.equal(r.actor_class, 'agent');
  assert.equal(r.agent_verified, false);
  assert.ok(!/signed/i.test(r.agent_name), r.agent_name);
});

test("Cloudflare's 'AI Crawler' category counts as a training crawler", () => {
  const kind = (cat) => classifyTelemetryActorFallback({ ua: 'SomeUnlistedClient/1.0', verified_bot_category: cat }).agent_kind;
  assert.equal(kind('AI Crawler'), 'ai-training');
  assert.equal(kind('AI Search'), 'ai-search');
  assert.equal(kind('AI Assistant'), 'ai-agent');
  assert.equal(kind('Search Engine Crawler'), '');
});
