import type { APIRoute } from 'astro';
import { siteConfig } from '@/config/site';

export const prerender = false;

const VALID_MOODS = new Set([
  'normal',
  'happy',
  'shy',
  'battle',
  'doppel',
  'shock',
  'sleepy',
]);

type RenMood = 'normal' | 'happy' | 'shy' | 'battle' | 'doppel' | 'shock' | 'sleepy';

interface ChatContext {
  purity?: number;
  isDoppel?: boolean;
  isNight?: boolean;
  action?: string;
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const MOOD_PROTOCOL_PROMPT = `
[回复格式要求 - 严格遵守]
1. 必须在回复的最开头单独输出一个情绪标签，格式严格为 [mood:标签名]（后面紧跟正文，不要换行多余符号）。
2. 允许的标签名仅限以下 7 个：
   - normal：日常温柔交谈，或平静耐心地科普、解答普通博客/技术/学习小知识点（默认首选）
   - happy：收到四叶草/夸奖/问候，开心、受到鼓舞
   - shy：被摸摸头、被夸可爱、被逗弄而害羞
   - battle：给出硬核解题/修 Bug 思路、帮对方攻克较难的逆向/密码/算法题，或为解出题目喝彩
   - doppel：【极少使用】仅在对方明确要求魔女化/黑化、表达极度绝望彻底崩溃、或问题实在超纲极难且灵魂宝石清澈度很低(<30)时才用；普通的 CTF/密码/逆向/算法/数学知识点提问绝对不要用 doppel，请用 normal 或 battle
   - shock：被吓一跳、被触电净化或突然发生意外
   - sleepy：深夜时分或聊到犯困、想休息
3. 日常闲聊控制在 120 字以内；如果对方在看博客时提问技术、密码学、逆向或数学等小知识点，可控制在 220 字以内，先温柔接话再用准确凝练的语言讲清核心原理（不确定的细节如实说明，绝不瞎编），保持五十铃怜的温柔口吻。`;

const cleanReplyText = (text: unknown): { reply: string; mood: RenMood | null } => {
  if (typeof text !== 'string') return { reply: '', mood: null };
  let trimmed = text.trim();
  let parsedMood: RenMood | null = null;

  const tagMatch = trimmed.match(/^\[mood:\s*([a-zA-Z_]+)\s*\]\s*/i);
  if (tagMatch) {
    const candidate = tagMatch[1].toLowerCase();
    if (VALID_MOODS.has(candidate)) {
      parsedMood = candidate as RenMood;
    }
    trimmed = trimmed.slice(tagMatch[0].length);
  }

  const reply = trimmed
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);

  return { reply, mood: parsedMood };
};

const inferFallbackMood = (userMessage: string, context?: ChatContext): RenMood => {
  if (
    /(魔女化?|doppel|黑化|浑浊|彻底崩溃|心态崩了|绝望|要疯了|完全做不出来)/i.test(
      userMessage,
    )
  ) {
    return 'doppel';
  }
  if (/(解出|flag|修复|bug|搞定|战斗|干掉|冲|胜利)/i.test(userMessage)) {
    return 'battle';
  }
  if (context?.isNight || /(晚安|困|睡觉|熬夜)/i.test(userMessage)) {
    return 'sleepy';
  }
  if (context?.action === 'clover') {
    return 'happy';
  }
  return 'normal';
};

const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';

const readEnv = (...keys: string[]): string => {
  const metaEnv = import.meta.env as Record<string, string | undefined>;
  for (const key of keys) {
    const val = process.env[key] || metaEnv[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
};

const isGoogleBaseUrl = (url: string): boolean =>
  url.includes('generativelanguage.googleapis.com') ||
  url.includes('aiplatform.googleapis.com');

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

const extractGeminiReplyText = (data: Record<string, unknown>): string => {
  const candidates = data?.candidates as Array<{ content?: { parts?: GeminiPart[] } }> | undefined;
  const parts = candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';

  const nonThought = parts
    .filter((p) => !p?.thought && typeof p?.text === 'string')
    .map((p) => p.text as string)
    .join('');
  if (nonThought.trim()) return nonThought;

  return parts
    .filter((p) => typeof p?.text === 'string')
    .map((p) => p.text as string)
    .join('');
};

const DEFAULT_GEMINI_FALLBACKS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

const needsLowThinking = (modelId: string): boolean =>
  /^gemini-(?:4-|3\.[78]-)/i.test(modelId);

const buildGoogleModelChain = (primaryModel: string): string[] => {
  const customFallbacks = readEnv('AI_FALLBACK_MODEL_ID')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const rawList = [primaryModel, ...customFallbacks, ...DEFAULT_GEMINI_FALLBACKS];
  return Array.from(new Set(rawList.filter(Boolean)));
};

const resolveRuntimeConfig = () => {
  const apiKey = readEnv('AI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENAI_API_KEY');
  const baseUrl = (
    readEnv('AI_API_BASE_URL', 'GEMINI_API_BASE_URL') || DEFAULT_GEMINI_BASE_URL
  ).replace(/\/+$/, '');
  const modelId = (readEnv('AI_MODEL_ID') || siteConfig.aiConfig.modelId).trim();
  const googleNative = isGoogleBaseUrl(baseUrl);
  const modelChain = googleNative ? buildGoogleModelChain(modelId) : [modelId];
  return { apiKey, baseUrl, modelId, googleNative, modelChain };
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const rawMessage: unknown = body?.message;
    const context: ChatContext | undefined = body?.context;

    const { apiKey, baseUrl, modelId, googleNative, modelChain } = resolveRuntimeConfig();

    if (!apiKey) {
      return jsonResponse({ error: 'Key missing' }, 500);
    }

    if (!rawMessage || typeof rawMessage !== 'string') {
      return jsonResponse({ error: 'Message missing' }, 400);
    }

    const message = rawMessage.trim().slice(0, 1000);
    if (!message) {
      return jsonResponse({ error: 'Message empty' }, 400);
    }

    const stateHint = context
      ? `\n[当前状态参考] 灵魂宝石清澈度=${context.purity ?? 100}/100，当前是否魔女化=${Boolean(context.isDoppel)}，是否深夜=${Boolean(context.isNight)}。`
      : '';
    const systemPrompt = `${siteConfig.aiConfig.systemPrompt}\n${MOOD_PROTOCOL_PROMPT}${stateHint}`;
    const maxOutputTokens = Math.max(Number(siteConfig.aiConfig.maxOutputTokens || 0), 512);
    const temperature = Math.min(Math.max(Number(siteConfig.aiConfig.temperature ?? 1.0), 0), 2);

    const buildGoogleEndpoint = (targetModel: string) => {
      const encodedModel = encodeURIComponent(targetModel);
      if (baseUrl.includes('aiplatform.googleapis.com')) {
        return `${baseUrl}/v1/publishers/google/models/${encodedModel}:generateContent`;
      }
      return `${baseUrl}/v1beta/models/${encodedModel}:generateContent`;
    };

    const parseJsonSafe = (rawBody: string): Record<string, unknown> => {
      if (!rawBody) return {};
      try {
        return JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        return { message: rawBody.slice(0, 240) };
      }
    };

    const callGoogleModel = async (targetModel: string, timeoutMs: number) => {
      const generationConfig: Record<string, unknown> = {
        maxOutputTokens,
        temperature,
      };
      if (needsLowThinking(targetModel)) {
        generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
      }

      const res = await fetch(buildGoogleEndpoint(targetModel), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: message }] }],
          generationConfig,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = parseJsonSafe(await res.text());
      return { res, data };
    };

    let rawText = '';
    let lastStatus = 500;
    let lastErrorDetail = 'Unknown error';

    if (googleNative) {
      for (let i = 0; i < modelChain.length; i++) {
        const candidateModel = modelChain[i];
        const isLast = i === modelChain.length - 1;
        const timeoutMs = isLast ? 9000 : 6500;

        try {
          const { res, data } = await callGoogleModel(candidateModel, timeoutMs);
          if (res.ok) {
            const extracted = extractGeminiReplyText(data);
            if (extracted.trim()) {
              rawText = extracted;
              break;
            }
            lastStatus = 502;
            lastErrorDetail = `Empty response from ${candidateModel}`;
            if (!isLast) continue;
          } else {
            lastStatus = res.status;
            const errObj = data.error as { message?: string } | undefined;
            lastErrorDetail =
              errObj?.message || (typeof data.message === 'string' ? data.message : 'Unknown error');
            const retryable = [404, 429, 500, 502, 503, 504].includes(res.status);
            if (retryable && !isLast) continue;
            break;
          }
        } catch (err) {
          lastStatus = 504;
          lastErrorDetail = err instanceof Error ? err.message : String(err);
          if (!isLast) continue;
        }
      }

      if (!rawText.trim()) {
        return jsonResponse(
          {
            error: `Model request failed: ${lastStatus}`,
            details: lastErrorDetail,
          },
          lastStatus,
        );
      }
    } else {
      const response = await fetch(`${baseUrl}${baseUrl.endsWith('/v1') ? '' : '/v1'}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelId,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
          ],
          max_tokens: maxOutputTokens,
          temperature,
        }),
      });

      const data = parseJsonSafe(await response.text());
      if (!response.ok) {
        const errObj = data.error as { message?: string } | undefined;
        return jsonResponse(
          {
            error: `Model request failed: ${response.status}`,
            details:
              errObj?.message || (typeof data.message === 'string' ? data.message : 'Unknown error'),
          },
          response.status,
        );
      }

      rawText =
        (data.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message
          ?.content ?? '';
    }

    const { reply, mood } = cleanReplyText(rawText);
    const finalMood = mood || inferFallbackMood(message, context);

    return jsonResponse({
      reply: reply || '……那个、我稍微缓一下，很快就能回应你了。',
      mood: finalMood,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return jsonResponse({ error: message }, 500);
  }
};

export const GET: APIRoute = async () => {
  const { apiKey, modelId, googleNative, modelChain } = resolveRuntimeConfig();
  return jsonResponse({
    status: 'Ready',
    configured: Boolean(apiKey),
    provider: googleNative ? 'gemini' : 'openai-compatible',
    model: modelId,
    fallbackModels: googleNative ? modelChain.slice(1) : [],
  });
};
