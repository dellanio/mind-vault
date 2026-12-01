import type { Env, VisionAnalysis } from '../types';
import { normalizeColors } from './markdown';
import { sanitizeTopics } from './topics';

function arrayBufferToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const VISION_PROMPT = [
  'Analyze this saved visual bookmark for a personal knowledge base (MindVault).',
  'Respond ONLY with a valid JSON object (no markdown outside JSON) with these exact keys:',
  '- "title": short, specific title in Portuguese (3 to 8 words, never generic like "Untitled")',
  '- "description": concise detailed visual description in Portuguese (1 to 3 sentences)',
  '- "ocr_text": any visible text transcribed cleanly (empty string if none)',
  '- "colors": array of 3 to 5 dominant hex colors (e.g. ["#1a1d24", "#e6edf3"])',
  '- "topics": array of up to 5 lowercase ASCII kebab-case tags (e.g. ["ui-design", "dark-mode"])',
].join('\n');

/**
 * Optional AI Vision enrichment. Supports both OpenAI-compatible Chat Completions
 * and Gemini generateContent APIs. Fail-open: returns null on missing config or error.
 */
export async function analyzeImageWithVision(
  env: Env,
  imageBytes: Uint8Array,
  mimeType: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VisionAnalysis | null> {
  const apiUrl = env.VISION_API_URL?.trim();
  const apiKey = env.VISION_API_KEY?.trim();
  const model = env.VISION_MODEL?.trim();

  if (!apiUrl || !apiKey || !model) {
    return null;
  }
  // Avoid huge inline base64 payloads (> 8 MB)
  if (imageBytes.byteLength === 0 || imageBytes.byteLength > 8 * 1024 * 1024) {
    return null;
  }

  const base64 = arrayBufferToBase64(imageBytes);
  const cleanMime = mimeType.split(';')[0].trim() || 'image/jpeg';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    let textContent = '';

    if (apiUrl.includes('generativelanguage.googleapis.com')) {
      const targetUrl = apiUrl.includes(':generateContent')
        ? apiUrl
        : `${apiUrl.replace(/\/+$/, '')}/models/${encodeURIComponent(model)}:generateContent`;
      const separator = targetUrl.includes('?') ? '&' : '?';
      const res = await fetchImpl(`${targetUrl}${separator}key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: VISION_PROMPT },
                { inline_data: { mime_type: cleanMime, data: base64 } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      textContent = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else {
      const res = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: VISION_PROMPT },
                {
                  type: 'image_url',
                  image_url: { url: `data:${cleanMime};base64,${base64}` },
                },
              ],
            },
          ],
        }),
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      textContent = data.choices?.[0]?.message?.content ?? '';
    }

    const parsed = extractJsonObject(textContent);
    if (!parsed) {
      return null;
    }

    return {
      title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
      description: typeof parsed.description === 'string' ? parsed.description.trim() : '',
      ocr_text: typeof parsed.ocr_text === 'string' ? parsed.ocr_text.trim() : '',
      colors: normalizeColors(
        Array.isArray(parsed.colors) ? parsed.colors.map((c) => String(c)) : [],
      ),
      topics: sanitizeTopics(
        Array.isArray(parsed.topics) ? parsed.topics.map((t) => String(t)) : [],
        5,
      ),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
