import {
  normalizeItemSuggestion,
  normalizeWardrobeSuggestion,
  type ItemSuggestion,
  type WardrobeSuggestion,
} from './suggestions';

export type SuggestionKind = 'wardrobe' | 'item';

export type SuggestionServiceResult =
  | {
      ok: true;
      status: 200;
      suggestion: WardrobeSuggestion | ItemSuggestion;
    }
  | {
      ok: false;
      status: number;
      error: {
        error: 'AI_CONFIG_ERROR' | 'AI_SERVICE_ERROR' | 'AI_RESPONSE_ERROR';
        message: string;
      };
    };

export interface SuggestionConfiguration {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  visionModel?: string;
}

export interface SuggestionServiceDependencies {
  configuration?: SuggestionConfiguration;
  fetchImpl?: typeof fetch;
  log?: (event: string, details: Record<string, unknown>) => void;
}

export type DescriptionValidationResult =
  | { ok: true; description: string }
  | { ok: false; message: string };

export type ImageValidationResult =
  | { ok: true; imageDataUrl: string }
  | { ok: false; message: string };

export interface SuggestionRequestOptions {
  imageDataUrl?: string;
}

export const MAX_VISION_IMAGE_DATA_URL_LENGTH = 3 * 1024 * 1024;

export const validateSuggestionImageDataUrl = (
  value: unknown,
): ImageValidationResult => {
  if (
    typeof value !== 'string'
    || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)
  ) {
    return { ok: false, message: '图片格式无效，请使用 JPG、PNG 或 WebP 图片。' };
  }
  if (value.length > MAX_VISION_IMAGE_DATA_URL_LENGTH) {
    return { ok: false, message: '图片处理后仍然太大，请换一张尺寸更小的图片。' };
  }
  return { ok: true, imageDataUrl: value };
};

export const validateSuggestionDescription = (
  value: unknown,
): DescriptionValidationResult => {
  if (typeof value !== 'string' || !value.trim()) {
    return { ok: false, message: '请先写一段描述。' };
  }
  const description = value.trim();
  if (description.length > 2000) {
    return { ok: false, message: '描述请控制在 2000 个字符以内。' };
  }
  return { ok: true, description };
};

interface ResolvedSuggestionConfiguration {
  baseUrl: string;
  apiKey: string;
  model: string;
  visionModel: string;
}

const readConfiguration = (
  provided?: SuggestionConfiguration,
): ResolvedSuggestionConfiguration => ({
  baseUrl: (provided?.baseUrl ?? process.env.PROXY_BASE_URL ?? '').trim(),
  apiKey: (provided?.apiKey ?? process.env.PROXY_API_KEY ?? '').trim(),
  model: (provided?.model ?? process.env.AI_MODEL ?? '').trim() || 'kimi-k2.7',
  visionModel: (provided?.visionModel ?? process.env.AI_VISION_MODEL ?? '').trim(),
});

const stripJsonFence = (content: string): string => content
  .trim()
  .replace(/^```(?:json)?\s*/i, '')
  .replace(/\s*```$/, '')
  .trim();

const responseError = (
  status: number,
  error: 'AI_CONFIG_ERROR' | 'AI_SERVICE_ERROR' | 'AI_RESPONSE_ERROR',
  message: string,
): SuggestionServiceResult => ({
  ok: false,
  status,
  error: { error, message },
});

export const requestJsonSuggestion = async (
  kind: SuggestionKind,
  description: string,
  dependencies: SuggestionServiceDependencies = {},
  options: SuggestionRequestOptions = {},
): Promise<SuggestionServiceResult> => {
  const configuration = readConfiguration(dependencies.configuration);
  const selectedModel = options.imageDataUrl
    ? configuration.visionModel || configuration.model
    : configuration.model;
  if (!configuration.baseUrl || !configuration.apiKey) {
    return responseError(
      500,
      'AI_CONFIG_ERROR',
      'AI 服务配置不完整，请稍后手动填写。',
    );
  }

  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const endpoint = `${configuration.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const fields = kind === 'wardrobe'
    ? 'suggestedName, suggestedType, summary, owner, subject, timeContext, locationContext, useCases, stylePreferences, colorPreferences, constraints, avoid, notes, tags'
    : 'suggestedName, category, material, color, silhouette, fit, season, thickness, colorSeason, visualWeight, itemNotes, styleTags, sceneTags';
  const languageRules = kind === 'item'
    ? 'suggestedName、styleTags、sceneTags 等用户可见自然语言必须使用简体中文。category 只允许：top, bottom, outerwear, dress, shoes, accessory, other。不要输出中英混排标签。'
    : '所有用户可见自然语言必须使用简体中文。不要输出中英混排标签。';
  const imageRules = options.imageDataUrl
    ? '即使图片中没有可识别衣物，也必须返回合法 JSON：使用 category "other"，并在 itemNotes 中简短说明无法确认，不要改用普通文字回答。'
    : '';
  const userContent = options.imageDataUrl
    ? [{
        type: 'image_url',
        image_url: { url: options.imageDataUrl },
      }, {
        type: 'text',
        text: `请识别图片中最主要、最居中的一件衣物，并按允许字段整理。用户补充的信息属于明确事实，应优先保留：${description.trim() || '无补充描述'}。无法从图片确认的材质、季节、厚度、品牌、价格或归属不要猜测；不要返回 ID 或存储字段。`,
      }]
    : description;

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${configuration.apiKey}`,
      },
      body: JSON.stringify({
        model: selectedModel,
        stream: false,
        response_format: { type: 'json_object' },
        messages: [{
          role: 'system',
          content: `Return one JSON object only. Allowed fields: ${fields}. ${languageRules} ${imageRules} Do not return IDs, timestamps, revisions, wardrobe ownership, or storage fields. Use empty arrays for uncertain list fields and omit uncertain scalar fields.`,
        }, {
          role: 'user',
          content: userContent,
        }],
      }),
    });
  } catch {
    dependencies.log?.('ai-suggestion-upstream-failed', {
      status: 0,
      model: selectedModel,
      requestId: null,
    });
    return responseError(
      502,
      'AI_SERVICE_ERROR',
      'AI 服务暂时不可用，请稍后重试。',
    );
  }

  const requestId = response.headers.get('x-request-id');
  if (!response.ok) {
    dependencies.log?.('ai-suggestion-upstream-failed', {
      status: response.status,
      model: selectedModel,
      requestId,
    });
    return responseError(
      response.status,
      'AI_SERVICE_ERROR',
      'AI 服务暂时不可用，请稍后重试。',
    );
  }

  try {
    const payload: unknown = await response.json();
    if (typeof payload !== 'object' || payload === null) throw new TypeError();
    const choices = 'choices' in payload ? payload.choices : undefined;
    if (!Array.isArray(choices) || choices.length === 0) throw new TypeError();
    const first = choices[0];
    if (typeof first !== 'object' || first === null || !('message' in first)) {
      throw new TypeError();
    }
    const message = first.message;
    if (
      typeof message !== 'object'
      || message === null
      || !('content' in message)
      || typeof message.content !== 'string'
    ) {
      throw new TypeError();
    }
    const parsed: unknown = JSON.parse(stripJsonFence(message.content));
    return {
      ok: true,
      status: 200,
      suggestion: kind === 'wardrobe'
        ? normalizeWardrobeSuggestion(parsed)
        : normalizeItemSuggestion(parsed),
    };
  } catch {
    dependencies.log?.('ai-suggestion-response-invalid', {
      status: response.status,
      model: selectedModel,
      requestId,
    });
    return responseError(
      502,
      'AI_RESPONSE_ERROR',
      'AI 返回的整理结果无法读取，请重试或手动填写。',
    );
  }
};
