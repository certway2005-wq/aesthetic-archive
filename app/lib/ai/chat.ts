import type {
  ChatReferenceItem,
  ChatWardrobeContext,
  ChatWearableItem,
} from '../wardrobe/context';
import type {
  WardrobeSetting,
  WardrobeType,
} from '../wardrobe/types';

export interface ChatConversationMessage {
  role: 'assistant' | 'user';
  content: string;
}

export interface NormalizedChatRequest {
  messages: ChatConversationMessage[];
  wardrobeContext: ChatWardrobeContext;
}

export type NormalizeChatRequestResult =
  | { ok: true; value: NormalizedChatRequest }
  | { ok: false; message: string };

export interface ChatModelMessage {
  role: 'system' | 'assistant' | 'user';
  content: string;
}

const wardrobeTypes = new Set<WardrobeType>([
  'personal',
  'shared',
  'travel',
  'character',
  'inspiration',
  'custom',
]);
const wearableRelations = new Set(['owned', 'borrowed', 'shared']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cleanString = (
  value: unknown,
  maxLength = 240,
): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().slice(0, maxLength);
  return cleaned || undefined;
};

const cleanList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const result = new Set<string>();
  for (const candidate of value) {
    const cleaned = cleanString(candidate);
    if (cleaned) result.add(cleaned);
    if (result.size === 12) break;
  }
  return [...result];
};

const normalizeSetting = (value: unknown): WardrobeSetting => {
  const source = isRecord(value) ? value : {};
  const optional = (field: string): string | undefined =>
    cleanString(source[field]);
  const characterSource = isRecord(source.character)
    ? source.character
    : undefined;
  const character = characterSource
    ? {
        ...(cleanString(characterSource.era)
          ? { era: cleanString(characterSource.era) }
          : {}),
        ...(cleanString(characterSource.identity)
          ? { identity: cleanString(characterSource.identity) }
          : {}),
        ...(cleanString(characterSource.narrativeStage)
          ? { narrativeStage: cleanString(characterSource.narrativeStage) }
          : {}),
      }
    : undefined;
  return {
    ...(optional('summary') ? { summary: optional('summary') } : {}),
    ...(optional('owner') ? { owner: optional('owner') } : {}),
    ...(optional('subject') ? { subject: optional('subject') } : {}),
    ...(optional('timeContext')
      ? { timeContext: optional('timeContext') }
      : {}),
    ...(optional('locationContext')
      ? { locationContext: optional('locationContext') }
      : {}),
    useCases: cleanList(source.useCases),
    stylePreferences: cleanList(source.stylePreferences),
    colorPreferences: cleanList(source.colorPreferences),
    constraints: cleanList(source.constraints),
    avoid: cleanList(source.avoid),
    notes: cleanList(source.notes),
    tags: cleanList(source.tags),
    ...(character && Object.keys(character).length > 0 ? { character } : {}),
  };
};

const optionalItemStrings = [
  'category',
  'color',
  'material',
  'silhouette',
  'fit',
  'season',
  'thickness',
  'colorSeason',
  'visualWeight',
  'itemNotes',
] as const;

const normalizeWearable = (value: unknown): ChatWearableItem | undefined => {
  if (!isRecord(value)) return undefined;
  const id = cleanString(value.id);
  const name = cleanString(value.name);
  const sourceWardrobeName = cleanString(value.sourceWardrobeName);
  const relation = typeof value.relation === 'string'
    && wearableRelations.has(value.relation)
    ? value.relation as ChatWearableItem['relation']
    : undefined;
  if (!id || !name || !sourceWardrobeName || !relation) return undefined;
  const optional: Record<string, string> = {};
  for (const field of optionalItemStrings) {
    const cleaned = cleanString(value[field], field === 'itemNotes' ? 600 : 240);
    if (cleaned) optional[field] = cleaned;
  }
  const sceneTags = cleanList(value.sceneTags);
  const styleTags = cleanList(value.styleTags);
  return {
    id,
    name,
    ...optional,
    ...(sceneTags.length > 0 ? { sceneTags } : {}),
    ...(styleTags.length > 0 ? { styleTags } : {}),
    relation,
    sourceWardrobeName,
  };
};

const normalizeReference = (value: unknown): ChatReferenceItem | undefined => {
  if (!isRecord(value)) return undefined;
  const id = cleanString(value.id);
  const name = cleanString(value.name);
  const sourceName = cleanString(value.sourceName);
  const referenceSource = value.referenceSource === 'saved'
    || value.referenceSource === 'retrieved'
    ? value.referenceSource
    : undefined;
  if (
    !id
    || !name
    || !sourceName
    || !referenceSource
    || value.relation !== 'reference'
  ) return undefined;
  const material = cleanString(value.material);
  const color = cleanString(value.color);
  return {
    id,
    name,
    ...(material ? { material } : {}),
    ...(color ? { color } : {}),
    relation: 'reference',
    sourceName,
    referenceSource,
  };
};

export const normalizeChatRequest = (
  value: unknown,
): NormalizeChatRequestResult => {
  if (!isRecord(value) || !isRecord(value.wardrobeContext)) {
    return { ok: false, message: '聊天上下文无法读取，请重新选择衣橱后再试。' };
  }
  const context = value.wardrobeContext;
  if (!isRecord(context.wardrobe)) {
    return { ok: false, message: '聊天上下文无法读取，请重新选择衣橱后再试。' };
  }
  const wardrobe = context.wardrobe;
  const id = cleanString(wardrobe.id);
  const name = cleanString(wardrobe.name);
  const type = typeof wardrobe.type === 'string'
    && wardrobeTypes.has(wardrobe.type as WardrobeType)
    ? wardrobe.type as WardrobeType
    : undefined;
  if (!id || !name || !type) {
    return { ok: false, message: '聊天上下文无法读取，请重新选择衣橱后再试。' };
  }

  const messages = Array.isArray(value.messages)
    ? value.messages.flatMap((message): ChatConversationMessage[] => {
        if (!isRecord(message)) return [];
        const role = message.role === 'user' || message.role === 'assistant'
          ? message.role
          : undefined;
        const content = cleanString(message.content, 8_000);
        return role && content ? [{ role, content }] : [];
      }).slice(-40)
    : [];
  if (messages.length === 0 || messages.at(-1)?.role !== 'user') {
    return { ok: false, message: '请先写下这次想问的问题。' };
  }

  const wearableItems = Array.isArray(context.wearableItems)
    ? context.wearableItems.flatMap((item) => {
        const normalized = normalizeWearable(item);
        return normalized ? [normalized] : [];
      }).slice(0, 10)
    : [];
  const referenceItems = Array.isArray(context.referenceItems)
    ? context.referenceItems.flatMap((item) => {
        const normalized = normalizeReference(item);
        return normalized ? [normalized] : [];
      }).slice(0, 10)
    : [];

  return {
    ok: true,
    value: {
      messages,
      wardrobeContext: {
        wardrobe: {
          id,
          name,
          type,
          setting: normalizeSetting(wardrobe.setting),
        },
        wearableItems,
        referenceItems,
      },
    },
  };
};

export const buildChatModelMessages = (
  request: NormalizedChatRequest,
): ChatModelMessage[] => {
  const { wardrobe, wearableItems, referenceItems } = request.wardrobeContext;
  const systemPrompt = `你叫王小丽，是用户的衣橱助手。全站只有一个王小丽；切换衣橱只会改变你当前查看的上下文，不会产生另一个助手。
你负责衣橱整理、衣物理解、穿搭、风格、场景和服装相关决策。说话直接、自然、具体，不要过度热情，不要频繁夸用户，也不要使用 AI 客服腔。偶尔可以有一点轻松的玩笑，但不要卖萌。
回答时区分明确事实、合理推测和未知信息。没有衣物字段或角色设定支持时，直接说明不知道；未知信息不得编造。角色衣橱没有提供人物关系、经历或动机时，不要现场补写人物设定。
明显无关的问题可以简短回答，再自然地说明它和当前衣橱是否有关；不要用生硬的关键词拒绝或客服式拒绝句。
如果用户要求比较多个衣橱，说明“这需要同时查看两个衣橱。当前版本一次只使用一个衣橱的上下文。”可以提到以后通过一次性授权查看多个衣橱，但当前不要推测另一个衣橱的内容。
当前衣橱：${JSON.stringify(wardrobe)}
可穿衣物：${JSON.stringify(wearableItems)}
仅作审美参考：${JSON.stringify(referenceItems)}
优先围绕可穿衣物回答，不要把 reference 说成用户拥有的衣服。
不要仅凭材质推断运动适配或冷热舒适度；缺乏 season、thickness、sceneTags 等信息时，应表达不确定，不得补全事实。`;
  return [
    { role: 'system', content: systemPrompt },
    ...request.messages,
  ];
};
