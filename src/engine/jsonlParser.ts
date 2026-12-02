import { ParsedTailResult, TailType } from '../types/catOnDuty';

const MAX_TAIL_BYTES = 64 * 1024;

function toNonNegInt(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return Math.round(val);
  }
  return 0;
}

function extractTokensFromUsageObject(usage: Record<string, unknown>): number {
  const total = toNonNegInt(usage.total_tokens) || toNonNegInt(usage.totalTokens);
  if (total > 0) return total;

  const input =
    toNonNegInt(usage.input_tokens) ||
    toNonNegInt(usage.inputTokens) ||
    toNonNegInt(usage.prompt_tokens) ||
    toNonNegInt(usage.promptTokens);
  const output =
    toNonNegInt(usage.output_tokens) ||
    toNonNegInt(usage.outputTokens) ||
    toNonNegInt(usage.completion_tokens) ||
    toNonNegInt(usage.completionTokens);
  const cacheRead =
    toNonNegInt(usage.cache_read_input_tokens) ||
    toNonNegInt(usage.cacheReadInputTokens) ||
    toNonNegInt(usage.cached_tokens) ||
    toNonNegInt(usage.cachedTokens);
  const cacheCreate =
    toNonNegInt(usage.cache_creation_input_tokens) ||
    toNonNegInt(usage.cacheCreationInputTokens);

  return input + output + cacheRead + cacheCreate;
}

/**
 * Extracts total tokens (input + output + cache read/creation) from a single
 * AI Agent JSONL record. Matches macOS Swift & Windows C# native scanners.
 */
export function extractTokensFromRecord(record: Record<string, unknown>): number {
  const candidates: unknown[] = [record.usage];

  const msg = record.message;
  if (msg && typeof msg === 'object' && !Array.isArray(msg)) {
    candidates.push((msg as Record<string, unknown>).usage);
  }

  const providerData = record.providerData;
  if (providerData && typeof providerData === 'object' && !Array.isArray(providerData)) {
    const pd = providerData as Record<string, unknown>;
    candidates.push(pd.usage, pd.rawUsage);
  }

  const meta = record._meta;
  if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
    candidates.push((meta as Record<string, unknown>).usage);
  }

  for (const cand of candidates) {
    if (cand && typeof cand === 'object' && !Array.isArray(cand)) {
      const tokens = extractTokensFromUsageObject(cand as Record<string, unknown>);
      if (tokens > 0) return tokens;
    }
  }

  return (
    toNonNegInt(record.total_tokens) ||
    toNonNegInt(record.totalTokens) ||
    toNonNegInt(record.tokens)
  );
}

function extractRecordDedupKey(record: Record<string, unknown>, lineIndex: number): string {
  const msg = record.message;
  if (msg && typeof msg === 'object' && !Array.isArray(msg)) {
    const msgId = (msg as Record<string, unknown>).id;
    if (typeof msgId === 'string' && msgId.length > 0) return `msg:${msgId}`;
  }
  if (typeof record.requestId === 'string' && record.requestId.length > 0) {
    return `req:${record.requestId}`;
  }
  if (typeof record.request_id === 'string' && record.request_id.length > 0) {
    return `req:${record.request_id}`;
  }
  if (typeof record.id === 'string' && record.id.length > 0) {
    return `id:${record.id}`;
  }
  return `line:${lineIndex}`;
}

/**
 * Exact port of `tailType(of:)` + v5.3.0 total token extractor:
 * - Reads up to the last 64KB of a `.jsonl` session log for tail activity detection
 * - Sums deduplicated token usage across all valid JSON lines in the log
 */
export function parseSessionTail(jsonlText: string): ParsedTailResult {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(jsonlText);
  const slicedText =
    bytes.length > MAX_TAIL_BYTES
      ? new TextDecoder().decode(bytes.slice(bytes.length - MAX_TAIL_BYTES))
      : jsonlText;

  const rawLines = slicedText.split('\n').map((l) => l.trim());
  const nonEmptyLines = rawLines.filter((l) => l.length > 0);

  let validJsonLines = 0;
  let detectedTail: TailType = 'none';
  let matchedLine: string | null = null;
  let matchedRecord: Record<string, unknown> | null = null;
  const dedupTokens = new Map<string, number>();

  for (let i = nonEmptyLines.length - 1; i >= 0; i--) {
    const line = nonEmptyLines[i];
    try {
      const obj = JSON.parse(line) as unknown;
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        continue;
      }
      validJsonLines++;
      const record = obj as Record<string, unknown>;

      const tokens = extractTokensFromRecord(record);
      if (tokens > 0) {
        const key = extractRecordDedupKey(record, i);
        const prev = dedupTokens.get(key) ?? 0;
        if (tokens > prev) dedupTokens.set(key, tokens);
      }

      const type = typeof record.type === 'string' ? record.type : null;
      if (!type) continue;

      if (detectedTail === 'none') {
        if (type === 'function_call' || type === 'function_call_result') {
          detectedTail = 'toolRunning';
          matchedLine = line;
          matchedRecord = record;
        } else if (type === 'message') {
          const role = typeof record.role === 'string' ? record.role : '';
          detectedTail = role === 'user' ? 'justSent' : 'msgDone';
          matchedLine = line;
          matchedRecord = record;
        }
      }
    } catch {
      continue;
    }
  }

  let tokensInLog = 0;
  for (const val of dedupTokens.values()) {
    tokensInLog += val;
  }

  return {
    tailType: detectedTail,
    matchedLine,
    matchedRecord,
    totalLines: nonEmptyLines.length,
    validJsonLines,
    tokensInLog,
  };
}

export const SAMPLE_JSONL_PRESETS: Record<
  string,
  { label: string; description: string; content: string }
> = {
  toolRunning: {
    label: 'Tool Running (function_call)',
    description: 'Agent 调用工具并消耗 Token — 小猫持续追玩具并吃进猫粮。',
    content: [
      '{"id":"turn-1","type":"message","role":"user","content":"Check why the menu bar icon flickers on wake."}',
      '{"id":"turn-2","type":"message","role":"assistant","content":"Inspecting WorkBuddyMonitor.swift...","usage":{"input_tokens":185000,"output_tokens":4200,"cache_read_input_tokens":1620000}}',
      '{"id":"turn-3","type":"function_call","name":"read_file","arguments":{"path":"WorkBuddyMonitor.swift"}}',
    ].join('\n'),
  },
  justSent: {
    label: 'User Just Sent (message/user)',
    description: '用户刚发新指令 — 小猫立刻起身奔跑追球。',
    content: [
      '{"id":"turn-10","type":"message","role":"assistant","content":"Build succeeded.","usage":{"input_tokens":92000,"output_tokens":1850,"cache_read_input_tokens":840000}}',
      '{"id":"turn-11","type":"message","role":"user","content":"Add daily 00:00 reset and 20M/100M feeding evolution."}',
    ].join('\n'),
  },
  msgDone: {
    label: 'Assistant Finished (message/assistant)',
    description: '本轮回复结束 — 进入冷静窗口，随后伸懒腰坐下待命。',
    content: [
      '{"id":"turn-20","type":"message","role":"user","content":"Add daily 00:00 reset and 20M/100M feeding evolution."}',
      '{"id":"turn-21","type":"function_call","name":"write_file","arguments":{"path":"petGrowthEngine.ts"}}',
      '{"id":"turn-22","type":"function_call_result","name":"write_file","status":"ok"}',
      '{"id":"turn-23","type":"message","role":"assistant","content":"Done! Daily token feeding evolution is live.","usage":{"input_tokens":240000,"output_tokens":8600,"cache_read_input_tokens":2850000}}',
    ].join('\n'),
  },
};
