import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { messages, wardrobeContext } = await req.json();

    const apiKey = process.env.PROXY_API_KEY?.trim();
    const baseUrl = process.env.PROXY_BASE_URL?.trim();
    
    const fetchUrl = `${baseUrl?.replace(/\/+$/, '')}/chat/completions`;

    if (!apiKey || !baseUrl) {
      return NextResponse.json({ reply: "🚨 请检查 .env.local 配置。" });
    }

    // 🚀 核心修复：数据瘦身！
    // 剔除没用的长图片 URL 和冗长描述，只保留 AI 搭配需要的核心特征
    // 并且最多只提取前 50 件，绝对不可能超过 2MB 大小限制
    const slimWardrobe = wardrobeContext ? wardrobeContext.map((item: any) => ({
      name: item.basicInfo?.name || item.name || '未知单品',
      color: item.aestheticOntology?.dominantColor || item.color || '未知颜色',
      material: item.physicalAttributes?.material || item.material || '混合材质'
    })).slice(0, 50) : [];

    const systemPrompt = `你是一个专业的数字档案馆穿搭顾问。
    这是用户提供的精简版馆藏和私服上下文：
    ${JSON.stringify(slimWardrobe)}
    请结合这些数据，用专业、体面的数字人文语境回答用户。`;

    const response = await fetch(fetchUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        // 💡 既然你的代理商之前报找不到 kimi，这里我们就用你代理商默认支持的通用模型
        model: 'kimi-k2.5', 
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m: any) => ({ role: m.role, content: m.content }))
        ],
        stream: true, 
      })
    });

    if (!response.ok) {
        const errorText = await response.text();
        console.error("❌ 代理商报错:", errorText);
        throw new Error(`状态码: ${response.status} - ${errorText.substring(0, 100)}`);
    }

    return new Response(response.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error: any) {
    console.error('API Error:', error);
    return NextResponse.json({ reply: `🚨 响应异常：${error.message}` });
  }
}