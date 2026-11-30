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
   - normal：日常温柔交谈
   - happy：收到四叶草/夸奖/问候，开心、受到鼓舞
   - shy：被摸摸头、被夸可爱、被逗弄而害羞
   - battle：给出硬核解题/修 Bug 思路、准备一起战斗或为解出题目喝彩
   - doppel：遇到极难的 CTF/算法/数学/崩溃难题，或者对方主动要求魔女化/灵魂宝石浑浊
   - shock：被吓一跳、被触电净化或突然发生意外
   - sleepy：深夜时分或聊到犯困、想休息
3. 正文控制在 180 字以内，保持五十铃怜的温柔口吻。`;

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
    /(魔女|doppel|黑化|浑浊|好难|太难|做不出|崩溃|救命|绝望|不会做|卡住|pwn|逆向|内核|密码题)/i.test(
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

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const message: unknown = body?.message;
    const context: ChatContext | undefined = body?.context;

    const apiKey = (
      process.env.AI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      ''
    ).trim();
    const baseUrl = (
      process.env.AI_API_BASE_URL ||
      process.env.GEMINI_API_BASE_URL ||
      'https://generativelanguage.googleapis.com'
    )
      .trim()
      .replace(/\/+$/, '');
    const modelId = (process.env.AI_MODEL_ID || siteConfig.aiConfig.modelId).trim();

    if (!apiKey) {
      return jsonResponse({ error: 'Key missing' }, 500);
    }

    if (!message || typeof message !== 'string') {
      return jsonResponse({ error: 'Message missing' }, 400);
    }

    const stateHint = context
      ? `\n[当前状态参考] 灵魂宝石清澈度=${context.purity ?? 100}/100，当前是否魔女化=${Boolean(context.isDoppel)}，是否深夜=${Boolean(context.isNight)}。`
      : '';
    const systemPrompt = `${siteConfig.aiConfig.systemPrompt}\n${MOOD_PROTOCOL_PROMPT}${stateHint}`;
    const maxOutputTokens = Math.max(Number(siteConfig.aiConfig.maxOutputTokens || 0), 512);

    const isGoogleNative = baseUrl.includes('generativelanguage.googleapis.com');
    const response = isGoogleNative
      ? await fetch(`${baseUrl}/v1beta/models/${modelId}:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: message }] }],
            generationConfig: {
              maxOutputTokens,
              temperature: siteConfig.aiConfig.temperature,
            },
          }),
        })
      : await fetch(`${baseUrl}${baseUrl.endsWith('/v1') ? '' : '/v1'}/chat/completions`, {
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
            temperature: siteConfig.aiConfig.temperature,
          }),
        });

    const data = await response.json();

    if (!response.ok) {
      return jsonResponse(
        {
          error: `Model request failed: ${response.status}`,
          details: data.error?.message || data.message || 'Unknown error',
        },
        response.status,
      );
    }

    const rawText = isGoogleNative
      ? data.candidates?.[0]?.content?.parts?.[0]?.text
      : data.choices?.[0]?.message?.content;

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

export const GET: APIRoute = async () =>
  jsonResponse({
    status: 'Ready',
    model: process.env.AI_MODEL_ID || siteConfig.aiConfig.modelId,
  });
