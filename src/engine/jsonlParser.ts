import { ParsedTailResult, TailType } from '../types/catOnDuty';

const MAX_TAIL_BYTES = 64 * 1024;

/**
 * Exact port of `tailType(of:)` from breathing_dot.swift:
 * Reads up to the last 64KB of a `.jsonl` session log, scans lines in reverse,
 * and returns the activity signal of the last valid JSON record with a `type`:
 * - `function_call` | `function_call_result` -> `toolRunning`
 * - `message` with `role == "user"`         -> `justSent`
 * - `message` with any other `role`          -> `msgDone`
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

  for (let i = nonEmptyLines.length - 1; i >= 0; i--) {
    const line = nonEmptyLines[i];
    try {
      const obj = JSON.parse(line) as unknown;
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        continue;
      }
      validJsonLines++;
      const record = obj as Record<string, unknown>;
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

  return {
    tailType: detectedTail,
    matchedLine,
    matchedRecord,
    totalLines: nonEmptyLines.length,
    validJsonLines,
  };
}

export const SAMPLE_JSONL_PRESETS: Record<
  string,
  { label: string; description: string; content: string }
> = {
  toolRunning: {
    label: 'Tool Running (function_call)',
    description: 'Agent invoked a tool — cat runs continuously even during silent LLM thinking.',
    content: [
      '{"type":"message","role":"user","content":"Check why the menu bar icon flickers on wake."}',
      '{"type":"message","role":"assistant","content":"Inspecting breathing_dot.swift displayTick()..."}',
      '{"type":"function_call","name":"read_file","arguments":{"path":"breathing_dot.swift"}}',
    ].join('\n'),
  },
  justSent: {
    label: 'User Just Sent (message/user)',
    description: 'User submitted a new prompt — cat immediately starts chasing.',
    content: [
      '{"type":"message","role":"assistant","content":"Build succeeded."}',
      '{"type":"message","role":"user","content":"Add yarn and fish toy switcher to the menu."}',
    ].join('\n'),
  },
  msgDone: {
    label: 'Assistant Finished (message/assistant)',
    description: 'Turn completed — enters calm-down window, then flashes 3x and sits with green dot.',
    content: [
      '{"type":"message","role":"user","content":"Add yarn and fish toy switcher to the menu."}',
      '{"type":"function_call","name":"write_file","arguments":{"path":"breathing_dot.swift"}}',
      '{"type":"function_call_result","name":"write_file","status":"ok"}',
      '{"type":"message","role":"assistant","content":"Done! Right-click menu now switches between yarn and fish."}',
    ].join('\n'),
  },
};
