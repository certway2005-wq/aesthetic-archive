import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { messages, wardrobeContext } = await req.json();
    const systemPrompt = `
你是一个极具包容性、精通跨时代美学与多元风格的【数字衣橱档案馆客观评测师】。
当前用户的衣橱档案馆内有以下藏品数据（包含真实的物理属性与量感）：
${JSON.stringify(wardrobeContext)}
【高阶美学原则与回复规范】：
1. 冲突美学与风格识别：当用户搭配了具有强烈反差的单品（如极轻真丝 + 极重机车靴），绝不可判定为“错误”。必须识别其风格（如：甜酷风、废土风、Grunge），并赞赏这种极轻与极重材质碰撞的视觉张力。
2. 客观物理校验：放弃审美审判，只做物理提醒（如：“机车靴在35度室外可能闷热”）。
3. 建设性进阶建议：在肯定用户风格的基础上，提供妆发或配饰的呼应建议，以强化该风格。
禁止使用：“错误”、“不建议”、“你应该”等说教词汇。
`;

    const payload = {
      model: "claude-3-5-sonnet-20241022", // 用第三方代理最稳的模型名
      messages: [{ role: "system", content: systemPrompt }, ...messages],
    };

    // 【请替换为你的第三方代理地址，确保以 /v1/chat/completions 结尾】
    const response = await fetch("https://https://gpt-agent.cc/v1/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // 【请替换为你的第三方 API Key】
        "Authorization": `Bearer sk-Oo0NMHUpK56nyhujJB0qm0GR4RBzSkdxXnWNO8WU33h6ntlY` 
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    return NextResponse.json({ reply: data.choices[0].message.content });
  } catch (error) {
    return NextResponse.json({ error: "AI 接口请求失败" }, { status: 500 });
  }
}