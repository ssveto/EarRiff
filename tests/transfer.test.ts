import { describe, expect, it } from 'vitest';
import { mergeRiffs, sameRiff, uniqueRiffId } from '../src/data/library';
import { furEliseOpening, odeToJoyOpening, RIFFS } from '../src/data/riffs';
import { decodeSharePayload, encodeSharePayload, parseRiffText } from '../src/data/transfer';

describe('local riff library', () => {
  it('generates collision-free ids', () => {
    expect(uniqueRiffId('My Riff', [])).toBe('my-riff');
    expect(uniqueRiffId('My Riff', ['my-riff'])).toBe('my-riff-2');
    expect(uniqueRiffId('My Riff', ['my-riff', 'my-riff-2'])).toBe('my-riff-3');
  });

  it('never lets an imported riff replace a built-in', () => {
    const clash = { ...odeToJoyOpening, title: 'Impostor' };
    const merged = mergeRiffs([clash]);
    expect(merged.find((riff) => riff.id === odeToJoyOpening.id)?.title).toBe(odeToJoyOpening.title);
  });

  it('keeps distinct user riffs', () => {
    const custom = { ...furEliseOpening, id: 'local-fur-elise', title: 'Local copy' };
    const merged = mergeRiffs([custom]);
    expect(merged).toHaveLength(RIFFS.length + 1);
    expect(merged.at(-1)?.title).toBe('Local copy');
  });

  it('detects duplicate riffs regardless of key order', () => {
    const reordered = Object.fromEntries(
      Object.entries(odeToJoyOpening).reverse(),
    ) as unknown as typeof odeToJoyOpening;
    expect(sameRiff(reordered, odeToJoyOpening)).toBe(true);
    const changed = { ...odeToJoyOpening, tempoBpm: odeToJoyOpening.tempoBpm + 1 };
    expect(sameRiff(changed, odeToJoyOpening)).toBe(false);
  });
});

describe('import parsing', () => {
  it('accepts raw canonical JSON', () => {
    const result = parseRiffText(JSON.stringify(odeToJoyOpening));
    expect(result.ok).toBe(true);
    expect(result.riff?.id).toBe(odeToJoyOpening.id);
  });

  it('accepts fenced JSON surrounded by prose', () => {
    const text = `Here is your riff:\n\`\`\`json\n${JSON.stringify(furEliseOpening, null, 2)}\n\`\`\`\nEnjoy.`;
    const result = parseRiffText(text);
    expect(result.ok).toBe(true);
    expect(result.riff?.title).toBe(furEliseOpening.title);
  });

  it('rejects prose without a riff', () => {
    const result = parseRiffText('I could not write a riff today.');
    expect(result.ok).toBe(false);
  });

  it('rejects valid JSON with invalid music data', () => {
    const broken = { ...odeToJoyOpening, timeSignature: '6/8' };
    const result = parseRiffText(JSON.stringify(broken));
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('timeSignature');
  });
});

describe('share payloads', () => {
  it('round-trips a riff through the URL payload', async () => {
    const payload = await encodeSharePayload(odeToJoyOpening);
    expect(payload).toMatch(/^[zj]\./);
    const result = await decodeSharePayload(payload);
    expect(result.ok).toBe(true);
    expect(result.riff?.id).toBe(odeToJoyOpening.id);
    expect(result.riff?.melody).toHaveLength(odeToJoyOpening.melody.length);
  });

  it('rejects a corrupted payload', async () => {
    const result = await decodeSharePayload('z.not-real-data');
    expect(result.ok).toBe(false);
  });

  it('rejects unknown payload versions', async () => {
    const result = await decodeSharePayload('x.abc');
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('Unsupported');
  });

  it('rejects oversized payloads before decoding', async () => {
    const result = await decodeSharePayload(`j.${'A'.repeat(200_001)}`);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('too large');
  });
});
