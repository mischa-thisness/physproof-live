// Zero-dependency, deterministic actor, AI agent, bot & scanner classifier.
// In Cloudflare Workers, `edge_wasm.ts` registers the bare-metal #![no_std] Rust `edge.wasm`
// `classify_actor` kernel at module load so every Worker + TelemetryHub DO classification runs
// in Wasm; direct Node unit tests without a `.wasm` loader seamlessly use the identical JS reference path.

export type ActorClass = 'human' | 'agent' | 'bot';
export type AgentKind =
  | ''
  | 'ai-agent'
  | 'ai-search'
  | 'ai-training'
  | 'mcp-client'
  | 'markdown-agent'
  | 'browser-agent'
  | 'api-agent';

export interface ActorClassification {
  actor_class: ActorClass;
  is_bot: boolean;
  agent_name: string;
  agent_vendor: string;
  agent_kind: AgentKind;
  agent_verified: boolean;
  agent_signals: string[];
}

export interface ActorTelemetryInput {
  browser?: string;
  gpu_summary?: string;
  webgpu?: number | boolean;
  as_org?: string;
  ua?: string;
  accept?: string;
  signature_agent?: string;
  has_web_bot_auth?: boolean;
  mcp_protocol?: string;
  verified_bot_category?: string;
  path?: string;
  access_mode?: string;
  webdriver?: boolean;
  webmcp?: boolean;
  automation_hints?: string[];
}

export type EdgeActorKernel = (info: ActorTelemetryInput) => ActorClassification | null;
export type EdgeScannerKernel = (path: string) => boolean;

let registeredEdgeKernel: EdgeActorKernel | null = null;
let registeredScannerKernel: EdgeScannerKernel | null = null;

/** Register the bare-metal `edge.wasm` `classify_actor` kernel (invoked by `edge_wasm.ts` at startup). */
export function registerEdgeActorKernel(kernel: EdgeActorKernel | null): void {
  registeredEdgeKernel = kernel;
}

/** Register the bare-metal `edge.wasm` `check_scanner_path` kernel (invoked by `edge_wasm.ts` at startup). */
export function registerEdgeScannerKernel(kernel: EdgeScannerKernel | null): void {
  registeredScannerKernel = kernel;
}

const SCANNER_PROBE_SUBSTRS: readonly string[] = [
  '/.ssh/',
  '/.env',
  '/.git/',
  '/.svn/',
  '/.npmrc',
  '/.vscode/',
  '/.bash_history',
  '.php',
  '.sql',
  '.tfstate',
  '.bak',
  'zzcanary-',
  '/wp-admin',
  '/wp-login',
  '/xmlrpc',
  '/phpinfo',
  '/actuator/',
  '/storage/logs/',
  '/docker-compose',
  '/secrets.json',
  '/server.key',
  '/backup.zip',
  '/backup.tar',
  '/dump.sql',
  '/config.xml',
  '/config.php',
  '/config.json',
  '/js/env.js',
  '/.aws/',
  '/.htaccess',
  '/.htpasswd',
  '/etc/passwd',
  '/../',
];

const SCANNER_PROBE_ENDS: readonly string[] = [
  '/.ssh',
  '/.git',
  '/.svn',
  '/.vscode',
  '/actuator',
  '/.aws',
];

/**
 * Detect automated vulnerability-scanner trap paths (`.env`, `/.ssh/`, `.php`, `wp-admin`, `.sql`,
 * `zzcanary-*`, `/actuator/*`, `/.git/*`, etc.). Requests hitting these paths must NEVER be
 * classified as AI agents or MCP clients.
 */
export function isScannerProbePath(path: string): boolean {
  if (!path) return false;
  if (registeredScannerKernel) return registeredScannerKernel(path);
  let end = path.length;
  const qIdx = path.indexOf('?');
  if (qIdx >= 0 && qIdx < end) end = qIdx;
  const hIdx = path.indexOf('#');
  if (hIdx >= 0 && hIdx < end) end = hIdx;
  if (end === 0) return false;
  const lower = path.slice(0, end).toLowerCase();
  for (let i = 0; i < SCANNER_PROBE_SUBSTRS.length; i++) {
    if (lower.includes(SCANNER_PROBE_SUBSTRS[i])) return true;
  }
  for (let i = 0; i < SCANNER_PROBE_ENDS.length; i++) {
    if (lower.endsWith(SCANNER_PROBE_ENDS[i])) return true;
  }
  return false;
}

const BOT_UA_RE =
  /HeadlessChrome|Playwright|Puppeteer|Selenium|PhantomJS|bot\b|crawler|spider|lighthouse|pagespeed|curl\/|wget\/|python-requests|python-httpx|aiohttp|Go-http-client|node-fetch|undici|axios\/|reqwest\/|GTmetrix|Pingdom|UptimeRobot|StatusCake|Datadog|Checkly/i;
const BOT_GPU_RE = /SwiftShader|llvmpipe|Mesa OffScreen|Microsoft Basic Render Driver/i;
const CLOUD_ORG_RE =
  /COLLYER QUAY|ACEVILLE|Tencent|Meta Platforms|Amazon Data Services|DigitalOcean|Hetzner|OVH|Linode|Alibaba|ByteDance|Huawei Cloud|Google Cloud|Oracle Cloud|Vultr|Choopa/i;
const DEDICATED_DATACENTER_ORG_RE =
  /COLLYER QUAY|ACEVILLE|Tencent|Meta Platforms|Amazon Data Services|DigitalOcean|Hetzner|OVH|Linode|Alibaba|ByteDance|Huawei Cloud|Vultr|Choopa/i;

export const KNOWN_AGENT_SIGNATURES: ReadonlyArray<{
  re: RegExp;
  name: string;
  vendor: string;
  kind: AgentKind;
}> = [
  // Interactive user-driven AI agents (1..19)
  { re: /Claude-User/i, name: 'Claude-User', vendor: 'Anthropic', kind: 'ai-agent' },
  { re: /ClaudeCode|Claude-Code/i, name: 'Claude Code', vendor: 'Anthropic', kind: 'ai-agent' },
  { re: /ChatGPT-User/i, name: 'ChatGPT-User', vendor: 'OpenAI', kind: 'ai-agent' },
  { re: /OpenAI-Operator|ChatGPT-Operator/i, name: 'OpenAI Operator', vendor: 'OpenAI', kind: 'ai-agent' },
  { re: /\bCodex\b/i, name: 'Codex', vendor: 'OpenAI', kind: 'ai-agent' },
  { re: /Antigravity/i, name: 'Antigravity', vendor: 'Google', kind: 'ai-agent' },
  { re: /Google-Agent/i, name: 'Google-Agent', vendor: 'Google', kind: 'ai-agent' },
  { re: /Google-NotebookLM|Google-GeminiNotebook/i, name: 'NotebookLM', vendor: 'Google', kind: 'ai-agent' },
  { re: /Gemini-Deep-Research|Google-Gemini/i, name: 'Gemini Agent', vendor: 'Google', kind: 'ai-agent' },
  { re: /Perplexity-User/i, name: 'Perplexity-User', vendor: 'Perplexity', kind: 'ai-agent' },
  { re: /MistralAI-User/i, name: 'MistralAI-User', vendor: 'Mistral', kind: 'ai-agent' },
  { re: /Amzn-User/i, name: 'Amzn-User', vendor: 'Amazon', kind: 'ai-agent' },
  { re: /Kimi-User/i, name: 'Kimi-User', vendor: 'Moonshot', kind: 'ai-agent' },
  { re: /meta-externalfetcher/i, name: 'Meta-ExternalFetcher', vendor: 'Meta', kind: 'ai-agent' },
  { re: /DuckAssistBot/i, name: 'DuckAssistBot', vendor: 'DuckDuckGo', kind: 'ai-agent' },
  { re: /FirecrawlAgent|FireCrawl/i, name: 'Firecrawl', vendor: 'Firecrawl', kind: 'ai-agent' },
  { re: /ModelContextProtocol|MCP-Client|mcp-remote|mcp-inspector/i, name: 'MCP Client', vendor: 'MCP', kind: 'mcp-client' },
  { re: /BrowserUse|browser-use|Stagehand|Skyvern/i, name: 'Browser Agent', vendor: 'Agentic Browser', kind: 'browser-agent' },
  { re: /\b(Cursor|Windsurf|Devin|Cline|Aider|OpenClaw)\b/i, name: 'Coding Agent', vendor: 'IDE Agent', kind: 'ai-agent' },
  // AI search & retrieval agents (20..24)
  { re: /OAI-SearchBot/i, name: 'OAI-SearchBot', vendor: 'OpenAI', kind: 'ai-search' },
  { re: /Claude-SearchBot/i, name: 'Claude-SearchBot', vendor: 'Anthropic', kind: 'ai-search' },
  { re: /PerplexityBot/i, name: 'PerplexityBot', vendor: 'Perplexity', kind: 'ai-search' },
  { re: /Google-CloudVertexBot/i, name: 'VertexBot', vendor: 'Google', kind: 'ai-search' },
  { re: /ExaBot|Tavily|Jina|YouBot|LangChain|LlamaIndex/i, name: 'AI Retrieval', vendor: 'AI Search', kind: 'ai-search' },
  // AI training & foundation-model crawlers (25..38)
  { re: /ClaudeBot|Claude-Web|anthropic-ai/i, name: 'ClaudeBot', vendor: 'Anthropic', kind: 'ai-training' },
  { re: /GPTBot/i, name: 'GPTBot', vendor: 'OpenAI', kind: 'ai-training' },
  { re: /Google-Extended/i, name: 'Google-Extended', vendor: 'Google', kind: 'ai-training' },
  { re: /Applebot-Extended/i, name: 'Applebot-Extended', vendor: 'Apple', kind: 'ai-training' },
  { re: /MistralAI-Training/i, name: 'MistralAI-Training', vendor: 'Mistral', kind: 'ai-training' },
  { re: /meta-externalagent/i, name: 'Meta-ExternalAgent', vendor: 'Meta', kind: 'ai-training' },
  { re: /Amazonbot/i, name: 'Amazonbot', vendor: 'Amazon', kind: 'ai-training' },
  { re: /cohere-ai/i, name: 'Cohere-AI', vendor: 'Cohere', kind: 'ai-training' },
  { re: /GrokBot|xAI-Bot|xAI-/i, name: 'GrokBot', vendor: 'xAI', kind: 'ai-training' },
  { re: /DeepSeek/i, name: 'DeepSeek', vendor: 'DeepSeek', kind: 'ai-training' },
  { re: /KimiBot/i, name: 'KimiBot', vendor: 'Moonshot', kind: 'ai-training' },
  { re: /Bytespider/i, name: 'Bytespider', vendor: 'ByteDance', kind: 'ai-training' },
  { re: /CCBot/i, name: 'CCBot', vendor: 'CommonCrawl', kind: 'ai-training' },
  { re: /Diffbot/i, name: 'Diffbot', vendor: 'Diffbot', kind: 'ai-training' },
];

const AGENT_DISCOVERY_PATH_RE =
  /^\/(?:llms(?:-full)?\.txt|agent-prompt\.txt|server\.json|ai\.txt|openapi\.json|sitemap\.xml|ro-crate-metadata\.json|datasets\.json|feed\.xml|citation\.cff|formalization\.yaml|mcp(?:\b|\/)|\.well-known\/(?:mcp|agent-skills|api-catalog|agent(?:-card)?\.json|search|graph|ai\.txt|tdmrep\.json))/i;
const LIVE_DATA_PATH_RE =
  /^\/(?:meta\.json|epistemic-manifest\.json|soc\.json|metal-status\.json|noetheron-fixtures\.json|lean-os\.json|forge-status\.json|proofs\.json|tags\.json|env-manifest\.json|grad-frontier\.json|citation-lock\.json|chronicle\.json|history\.json|changes\.json|control-cert\.json|phase2-controllers\.json|tours\.json|rlvr-dossiers\.jsonl|lab\.json|lab-pi\.json|lab-quest\.json|lab-silicon\.json|lab-sweep\.json|lab-magic\.json|lab-ym\.json|lab-zeta\.json|lab-v2\.json|lab-omnibus\.json|lab-campaigns\.json|engine\.bin|engine\.json|engine-nodes-[0-9]+\.bin|dossier-[a-zA-Z0-9_-]+\.json|proof-[a-zA-Z0-9_-]+\.ndjson\.gz|physproof\.bin|vendor\.bin|graph\.bin|pci-simplex\.bin|soc-die\.bin)$|^\/*\?(?:log=|src(?:=|&)|format=(?:md|markdown|json)\b)/i;
const CLI_CLIENT_RE =
  /\b(curl|wget|python-httpx|python-requests|aiohttp|urllib|Go-http-client|node-fetch|undici|axios|reqwest|Bun|Deno|httpie|PowerShell)\b/i;

const ACTOR_CLASS_TABLE: readonly ActorClass[] = ['human', 'agent', 'bot'];
const AGENT_KIND_TABLE: readonly AgentKind[] = [
  '',
  'ai-agent',
  'ai-search',
  'ai-training',
  'mcp-client',
  'markdown-agent',
  'browser-agent',
  'api-agent',
];
const VENDOR_TABLE: readonly string[] = [
  '',
  'Anthropic',
  'OpenAI',
  'Google',
  'Perplexity',
  'Mistral',
  'Amazon',
  'Moonshot',
  'Meta',
  'DuckDuckGo',
  'Firecrawl',
  'MCP',
  'Agentic Browser',
  'IDE Agent',
  'AI Search',
  'Apple',
  'Cohere',
  'xAI',
  'DeepSeek',
  'ByteDance',
  'CommonCrawl',
  'Diffbot',
  'Web Bot Auth',
  'Cloudflare',
  'Agent HTTP',
  'Cloudflare Verified',
  'Programmatic',
  'Browser Agent',
  'Microsoft',
];
const CLI_NAME_TABLE: readonly string[] = [
  '',
  'curl',
  'wget',
  'python-httpx',
  'python-requests',
  'aiohttp',
  'urllib',
  'Go-http-client',
  'node-fetch',
  'undici',
  'axios',
  'reqwest',
  'Bun',
  'Deno',
  'httpie',
  'PowerShell',
];

function inferSignatureAgentHost(sigAgent: string): string {
  const clean = sigAgent.replace(/^["'\s]+|["'\s]+$/g, '');
  if (!clean) return 'Unchecked Agent';
  try {
    return new URL(clean).hostname.replace(/^www\./, '');
  } catch (_) {
    return clean.slice(0, 48);
  }
}

function inferSignatureAgent(sigAgent: string): { name: string; vendor: string } {
  const clean = sigAgent.replace(/^["'\s]+|["'\s]+$/g, '');
  if (!clean) return { name: 'Unchecked Agent', vendor: 'Web Bot Auth' };
  const lower = clean.toLowerCase();
  if (lower.includes('openai') || lower.includes('chatgpt')) return { name: 'OpenAI Agent (unchecked)', vendor: 'OpenAI' };
  if (lower.includes('anthropic') || lower.includes('claude')) return { name: 'Claude Agent (unchecked)', vendor: 'Anthropic' };
  if (lower.includes('google') || lower.includes('gemini')) return { name: 'Google Agent (unchecked)', vendor: 'Google' };
  if (lower.includes('perplexity')) return { name: 'Perplexity Agent (unchecked)', vendor: 'Perplexity' };
  if (lower.includes('cloudflare')) return { name: 'Cloudflare Agent', vendor: 'Cloudflare' };
  return { name: inferSignatureAgentHost(clean), vendor: 'Web Bot Auth' };
}

/** Decode packed `u64` result from bare-metal `edge.wasm` `classify_actor()` into `ActorClassification`. */
export function decodeEdgeActorResult(packed: bigint, info: ActorTelemetryInput): ActorClassification {
  const lo = Number(packed & 0xffffffffn);
  const sigFlags = Number((packed >> 32n) & 0xffffffn);

  const isScanner = ((lo >>> 4) & 1) === 1;
  if (isScanner) {
    return {
      actor_class: 'bot',
      is_bot: true,
      agent_name: '',
      agent_vendor: '',
      agent_kind: '',
      agent_verified: false,
      agent_signals: ['scanner:probe-path'],
    };
  }

  const actorClass = ACTOR_CLASS_TABLE[lo & 0x3] || 'human';
  const isBot = ((lo >>> 2) & 1) === 1;
  const agentVerified = ((lo >>> 3) & 1) === 1;
  const agentKind = AGENT_KIND_TABLE[(lo >>> 5) & 0x7] || '';
  const nameCode = (lo >>> 8) & 0x7f;
  const agentVendor = VENDOR_TABLE[(lo >>> 15) & 0x1f] || '';
  const cliName = CLI_NAME_TABLE[(lo >>> 20) & 0x1f] || '';
  const matchedSigIdx = (lo >>> 25) & 0x3f;

  const sigAgent = (info.signature_agent || '').trim();
  const mcpProto = (info.mcp_protocol || '').trim();
  const verifiedCat = (info.verified_bot_category || '').trim();
  const path = info.path || '';
  const asOrg = info.as_org || '';
  const hints = Array.isArray(info.automation_hints) ? info.automation_hints : [];

  let agentName = '';
  if (nameCode >= 1 && nameCode <= KNOWN_AGENT_SIGNATURES.length) {
    agentName = KNOWN_AGENT_SIGNATURES[nameCode - 1].name;
  } else {
    switch (nameCode) {
      case 40: agentName = 'OpenAI Agent (unchecked)'; break;
      case 41: agentName = 'Claude Agent (unchecked)'; break;
      case 42: agentName = 'Google Agent (unchecked)'; break;
      case 43: agentName = 'Perplexity Agent (unchecked)'; break;
      case 44: agentName = 'Cloudflare Agent'; break;
      case 45: agentName = inferSignatureAgentHost(sigAgent); break;
      case 46: agentName = 'Unchecked Agent'; break;
      case 47: agentName = cliName ? `MCP (${cliName})` : 'MCP Client'; break;
      case 48: agentName = cliName ? `${cliName} (Markdown)` : 'Markdown Agent'; break;
      case 49: agentName = verifiedCat.slice(0, 48); break;
      case 50: agentName = cliName ? `${cliName} (Discovery)` : 'Discovery Agent'; break;
      case 51: agentName = cliName || 'API Agent'; break;
      case 52: agentName = 'Playwright WebMCP'; break;
      case 53: agentName = 'Puppeteer WebMCP'; break;
      case 54: agentName = 'WebMCP Browser Agent'; break;
      case 55: agentName = cliName; break;
      case 56: agentName = 'HeadlessChrome'; break;
      case 57: agentName = 'Playwright'; break;
      case 58: agentName = 'Puppeteer'; break;
      case 59: agentName = 'Lighthouse'; break;
      case 60: agentName = 'Googlebot'; break;
      case 61: agentName = 'Bingbot'; break;
      default: agentName = '';
    }
  }

  const signals: string[] = [];
  if ((sigFlags & (1 << 1)) !== 0 && matchedSigIdx >= 1 && matchedSigIdx <= KNOWN_AGENT_SIGNATURES.length) {
    signals.push(`ua:${KNOWN_AGENT_SIGNATURES[matchedSigIdx - 1].name}`);
  }
  if ((sigFlags & (1 << 2)) !== 0) {
    signals.push(
      sigAgent
        ? `rfc9421:${sigAgent.replace(/^["']|["']$/g, '').slice(0, 64)}`
        : 'rfc9421:web-bot-auth'
    );
  }
  if ((sigFlags & (1 << 3)) !== 0) {
    signals.push(mcpProto ? `mcp:${mcpProto.slice(0, 24)}` : 'mcp:streamable-http');
  }
  if ((sigFlags & (1 << 4)) !== 0) signals.push('accept:text/markdown');
  if ((sigFlags & (1 << 5)) !== 0) signals.push(`cf:${verifiedCat.slice(0, 40)}`);
  if ((sigFlags & (1 << 6)) !== 0) signals.push(`endpoint:${path.split('?')[0].slice(0, 48)}`);
  if ((sigFlags & (1 << 7)) !== 0) signals.push(`edge-data:${path.slice(0, 48)}`);
  if ((sigFlags & (1 << 8)) !== 0) signals.push('capability:webmcp');
  if ((sigFlags & (1 << 9)) !== 0) signals.push('browser:webdriver');
  for (let i = 0; i < hints.length; i++) {
    const h = hints[i];
    if (h !== 'webmcp' && h !== 'webdriver' && !signals.includes(`browser:${h}`)) {
      signals.push(`browser:${h}`);
    }
  }
  if ((sigFlags & (1 << 10)) !== 0 && cliName) signals.push(`cli:${cliName}`);
  else if ((sigFlags & (1 << 11)) !== 0) signals.push('ua:HeadlessChrome');
  else if ((sigFlags & (1 << 12)) !== 0) signals.push('ua:Playwright');
  else if ((sigFlags & (1 << 13)) !== 0) signals.push('ua:Puppeteer');
  else if ((sigFlags & (1 << 14)) !== 0) signals.push('ua:Lighthouse');
  else if ((sigFlags & (1 << 15)) !== 0) signals.push('ua:Googlebot');
  else if ((sigFlags & (1 << 16)) !== 0) signals.push('ua:Bingbot');
  else if ((sigFlags & (1 << 17)) !== 0) signals.push('ua:bot-pattern');
  else if ((sigFlags & (1 << 18)) !== 0) signals.push('gpu:software-renderer');
  else if ((sigFlags & (1 << 19)) !== 0) signals.push(`asn:${asOrg.slice(0, 32)}`);

  return {
    actor_class: actorClass,
    is_bot: isBot,
    agent_name: agentName.slice(0, 64),
    agent_vendor: agentVendor.slice(0, 48),
    agent_kind: agentKind,
    agent_verified: agentVerified,
    agent_signals: signals.slice(0, 12),
  };
}

function canonicalCliName(raw: string): string {
  const lower = raw.toLowerCase();
  for (let i = 1; i < CLI_NAME_TABLE.length; i++) {
    if (CLI_NAME_TABLE[i].toLowerCase() === lower) return CLI_NAME_TABLE[i];
  }
  return raw;
}

/** Exact deterministic JS reference implementation (used when running standalone Node tests without `.wasm` loader). */
export function classifyTelemetryActorFallback(info: ActorTelemetryInput): ActorClassification {
  const path = info.path || '';

  // 0. Hard vulnerability-scanner trap-path firewall: NEVER classify scanner probes as agent/mcp-client
  if (isScannerProbePath(path)) {
    return {
      actor_class: 'bot',
      is_bot: true,
      agent_name: '',
      agent_vendor: '',
      agent_kind: '',
      agent_verified: false,
      agent_signals: ['scanner:probe-path'],
    };
  }

  const browser = info.browser || '';
  const ua = info.ua || '';
  const combinedUa = `${browser} ${ua}`.trim();
  const accept = info.accept || '';
  const sigAgent = (info.signature_agent || '').trim();
  const mcpProto = (info.mcp_protocol || '').trim();
  const verifiedCat = (info.verified_bot_category || '').trim();
  const accessMode = info.access_mode || '';
  const hints = Array.isArray(info.automation_hints) ? info.automation_hints : [];

  const signals: string[] = [];
  let actorClass: ActorClass = 'human';
  let agentName = '';
  let agentVendor = '';
  let agentKind: AgentKind = '';
  let agentVerified = false;

  const cliRawMatch = combinedUa.match(CLI_CLIENT_RE);
  const cliName = cliRawMatch ? canonicalCliName(cliRawMatch[1]) : '';

  // 1. Named AI Agent / AI Search / AI Training UA signatures
  for (const sig of KNOWN_AGENT_SIGNATURES) {
    if (sig.re.test(combinedUa)) {
      actorClass = 'agent';
      agentName = sig.name;
      agentVendor = sig.vendor;
      agentKind = sig.kind;
      signals.push(`ua:${sig.name}`);
      break;
    }
  }

  // 2. RFC 9421 Web Bot Auth (Signature-Agent)
  if (sigAgent || info.has_web_bot_auth) {
    // The Worker doesn't check the signature, so the header alone doesn't make an agent verified.
    actorClass = 'agent';
    signals.push(
      sigAgent
        ? `rfc9421:${sigAgent.replace(/^["']|["']$/g, '').slice(0, 64)}`
        : 'rfc9421:web-bot-auth'
    );
    if (!agentName) {
      const inferred = inferSignatureAgent(sigAgent);
      agentName = inferred.name;
      agentVendor = inferred.vendor;
    }
    if (!agentKind) agentKind = 'ai-agent';
  }

  // 3. MCP protocol signal
  if (mcpProto || accessMode === 'mcp') {
    actorClass = 'agent';
    agentKind = 'mcp-client';
    signals.push(mcpProto ? `mcp:${mcpProto.slice(0, 24)}` : 'mcp:streamable-http');
    if (!agentName) {
      agentName = cliName ? `MCP (${cliName})` : 'MCP Client';
      agentVendor = 'MCP';
    }
  }

  // 4. Markdown for Agents negotiation (Accept: text/markdown)
  if (/\btext\/markdown\b/i.test(accept)) {
    actorClass = 'agent';
    signals.push('accept:text/markdown');
    if (!agentKind) agentKind = 'markdown-agent';
    if (!agentName) {
      agentName = cliName ? `${cliName} (Markdown)` : 'Markdown Agent';
      agentVendor = 'Agent HTTP';
    }
  }

  // 5. Cloudflare verifiedBotCategory
  if (verifiedCat) {
    signals.push(`cf:${verifiedCat.slice(0, 40)}`);
    if (/ai|agent|assistant|llm/i.test(verifiedCat)) {
      actorClass = 'agent';
      agentVerified = true;
      if (!agentKind) {
        // Cloudflare calls training crawlers "AI Crawler"
        agentKind = /train|ai crawler/i.test(verifiedCat)
          ? 'ai-training'
          : /search/i.test(verifiedCat)
            ? 'ai-search'
            : 'ai-agent';
      }
      if (!agentName) {
        agentName = verifiedCat.slice(0, 48);
        agentVendor = 'Cloudflare Verified';
      }
    }
  }

  // 6. Agent discovery paths (/llms.txt, /.well-known/mcp*, etc.)
  if (AGENT_DISCOVERY_PATH_RE.test(path)) {
    actorClass = 'agent';
    signals.push(`endpoint:${path.split('?')[0].slice(0, 48)}`);
    if (!agentKind) agentKind = 'ai-agent';
    if (!agentName) {
      agentName = cliName ? `${cliName} (Discovery)` : 'Discovery Agent';
      agentVendor = 'Agent HTTP';
    }
  }

  // 7. Direct non-JS edge programmatic reads of live feeds / Silicon / OS / Lean data
  if (accessMode === 'edge-http' && LIVE_DATA_PATH_RE.test(path)) {
    const wantsMachineData =
      /\b(?:application\/(?:json|ld\+json|atom\+xml|x-ndjson|x-protobuf|yaml)|text\/yaml)\b/i.test(accept) ||
      Boolean(cliName);
    if (wantsMachineData && actorClass === 'human') {
      actorClass = 'agent';
      agentKind = 'api-agent';
      agentName = cliName || 'API Agent';
      agentVendor = 'Programmatic';
    }
    signals.push(`edge-data:${path.slice(0, 48)}`);
  }

  // 8. Browser WebMCP / automation hints
  const hasWebMcp = Boolean(info.webmcp) || hints.includes('webmcp');
  const hasAuto =
    Boolean(info.webdriver) ||
    hints.some(
      (h) =>
        h === 'webdriver' ||
        h === 'playwright' ||
        h === 'puppeteer' ||
        h === 'phantom' ||
        h === 'headless-ua'
    );
  if (hasWebMcp) signals.push('capability:webmcp');
  if (info.webdriver || hints.includes('webdriver')) signals.push('browser:webdriver');
  for (const h of hints) {
    if (h !== 'webmcp' && h !== 'webdriver' && !signals.includes(`browser:${h}`)) {
      signals.push(`browser:${h}`);
    }
  }

  if (hasAuto && hasWebMcp) {
    actorClass = 'agent';
    if (!agentKind) agentKind = 'browser-agent';
    if (!agentName) {
      agentName = hints.includes('playwright')
        ? 'Playwright WebMCP'
        : hints.includes('puppeteer')
          ? 'Puppeteer WebMCP'
          : 'WebMCP Browser Agent';
      agentVendor = 'Browser Agent';
    }
  }

  // 9. Fallback automated / headless bot detection (keeps human cohort pure)
  if (actorClass === 'human') {
    const gpu = info.gpu_summary || '';
    const asOrg = info.as_org || '';
    const hasWebGpu = Boolean(info.webgpu);
    if (hasAuto || BOT_UA_RE.test(browser) || BOT_UA_RE.test(ua)) {
      actorClass = 'bot';
      if (cliName) {
        agentName = cliName;
        signals.push(`cli:${cliName}`);
      } else if (/HeadlessChrome/i.test(combinedUa)) {
        agentName = 'HeadlessChrome';
        signals.push('ua:HeadlessChrome');
      } else if (/Playwright/i.test(combinedUa)) {
        agentName = 'Playwright';
        signals.push('ua:Playwright');
      } else if (/Puppeteer/i.test(combinedUa)) {
        agentName = 'Puppeteer';
        signals.push('ua:Puppeteer');
      } else if (/Lighthouse|PageSpeed/i.test(combinedUa)) {
        agentName = 'Lighthouse';
        signals.push('ua:Lighthouse');
      } else if (/Googlebot/i.test(combinedUa)) {
        agentName = 'Googlebot';
        agentVendor = 'Google';
        signals.push('ua:Googlebot');
      } else if (/Bingbot/i.test(combinedUa)) {
        agentName = 'Bingbot';
        agentVendor = 'Microsoft';
        signals.push('ua:Bingbot');
      } else {
        signals.push('ua:bot-pattern');
      }
    } else if (BOT_GPU_RE.test(gpu)) {
      actorClass = 'bot';
      signals.push('gpu:software-renderer');
    } else if (
      (!hasWebGpu || gpu === 'none' || gpu === '') &&
      asOrg &&
      (DEDICATED_DATACENTER_ORG_RE.test(asOrg) || (gpu !== '' && CLOUD_ORG_RE.test(asOrg)))
    ) {
      actorClass = 'bot';
      signals.push(`asn:${asOrg.slice(0, 32)}`);
    }
  }

  return {
    actor_class: actorClass,
    is_bot: actorClass !== 'human',
    agent_name: agentName.slice(0, 64),
    agent_vendor: agentVendor.slice(0, 48),
    agent_kind: agentKind,
    agent_verified: agentVerified,
    agent_signals: signals.slice(0, 12),
  };
}

export function classifyTelemetryActor(info: ActorTelemetryInput): ActorClassification {
  if (registeredEdgeKernel) {
    const wasmRes = registeredEdgeKernel(info);
    if (wasmRes) return wasmRes;
  }
  return classifyTelemetryActorFallback(info);
}

export function isBotTelemetrySession(info: ActorTelemetryInput): boolean {
  return classifyTelemetryActor(info).is_bot;
}
