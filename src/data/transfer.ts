import { slugify } from './library';
import { validateRiff, type ValidationResult } from '../music/validate';
import type { Riff } from '../types/riff';

const SHARE_KEY = 'riff';
const SHARE_VERSION = 1;
const COMPRESSED_PREFIX = 'z.';
const PLAIN_PREFIX = 'j.';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function canCompress(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Canonical JSON for export. Stable key order matches the schema docs. */
export function riffToJson(riff: Riff): string {
  return JSON.stringify(riff, null, 2);
}

export function downloadRiff(riff: Riff): void {
  const blob = new Blob([riffToJson(riff)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slugify(riff.title)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Accepts raw JSON, fenced JSON, or prose that contains one JSON object. */
export function parseRiffText(text: string): ValidationResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, errors: ['The file is empty.'] };

  const candidates: string[] = [trimmed];
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) candidates.push(fenced[1].trim());
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) candidates.push(trimmed.slice(first, last + 1));

  let lastError = 'Could not find a JSON object in the text.';
  for (const candidate of candidates) {
    try {
      return validateRiff(JSON.parse(candidate));
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  return { ok: false, errors: [`Invalid JSON: ${lastError}`] };
}

export async function encodeSharePayload(riff: Riff): Promise<string> {
  const json = JSON.stringify({ v: SHARE_VERSION, riff });
  const bytes = new TextEncoder().encode(json);
  if (canCompress()) {
    try {
      const compressed = await deflate(bytes);
      return COMPRESSED_PREFIX + toBase64Url(compressed);
    } catch {
      // Fall through to plain base64url.
    }
  }
  return PLAIN_PREFIX + toBase64Url(bytes);
}

export async function decodeSharePayload(payload: string): Promise<ValidationResult> {
  if (payload.length > 200_000) {
    return { ok: false, errors: ['The shared riff payload is too large.'] };
  }
  try {
    let bytes: Uint8Array;
    if (payload.startsWith(COMPRESSED_PREFIX)) {
      if (!canCompress()) {
        return { ok: false, errors: ['This browser cannot decompress the shared riff.'] };
      }
      bytes = await inflate(fromBase64Url(payload.slice(COMPRESSED_PREFIX.length)));
    } else if (payload.startsWith(PLAIN_PREFIX)) {
      bytes = fromBase64Url(payload.slice(PLAIN_PREFIX.length));
    } else {
      return { ok: false, errors: ['Unsupported share payload version.'] };
    }

    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as { v?: number; riff?: unknown };
    if (parsed.v !== SHARE_VERSION) {
      return { ok: false, errors: [`Shared riff version ${String(parsed.v)} is not supported.`] };
    }
    return validateRiff(parsed.riff);
  } catch (error) {
    return {
      ok: false,
      errors: [`Could not read the shared riff: ${error instanceof Error ? error.message : 'unknown error'}`],
    };
  }
}

export async function buildShareUrl(riff: Riff, baseUrl = window.location.href): Promise<string> {
  const payload = await encodeSharePayload(riff);
  const url = new URL(baseUrl);
  url.hash = `${SHARE_KEY}=${payload}`;
  return url.toString();
}

export function readSharePayloadFromHash(hash = window.location.hash): string | null {
  const raw = hash.replace(/^#/, '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  return params.get(SHARE_KEY);
}

export async function renderShareLink(riff: Riff): Promise<string> {
  return buildShareUrl(riff);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
