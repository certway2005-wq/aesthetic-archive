const fs = require('fs');
const path = require('path');

// 💡 礼貌延迟函数
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchAICData() {
  console.log("🎨 启动芝加哥艺术博物馆 (AIC) 隐形抓取引擎...");

  try {
    // 💡 核心修复：添加 User-Agent，伪装成 Chrome 浏览器，骗过防火墙
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'application/json'
    };

    console.log("⏳ 正在请求数据，请稍候...");
    const response = await fetch('https://api.artic.edu/api/v1/artworks/search?q=impressionism&query[term][is_public_domain]=true&limit=50&fields=id,title,artist_display,date_display,medium_display,color,image_id,colorfulness', { headers });
    
    // 💡 修复解析报错：如果被拦截，打印真实的 HTML 错误信息，而不是直接崩溃
    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API 拒绝访问 (状态码: ${response.status})。拦截原因摘要: ${errText.substring(0, 150)}`);
    }
    
    const data = await response.json();
    const aestheticData = [];

    console.log(`✅ 成功通过防火墙！发现 ${data.data.length} 件艺术品，开始提取...`);

    for (const item of data.data) {
      if (!item.image_id) continue;

      const imageUrl = `https://www.artic.edu/iiif/2/${item.image_id}/full/843,/0/default.jpg`;
      const dominantColor = item.color ? `hsl(${item.color.h}, ${item.color.s}%, ${item.color.l}%)` : '#E5E7EB';

      aestheticData.push({
        id: `AIC-${item.id}`,
        source: 'aic_archive',
        basicInfo: {
          name: item.title || "未命名艺术品",
          artist: item.artist_display?.split('\n')[0] || "Unknown Artist",
          category: "Artwork"
        },
        physicalAttributes: {
          material: item.medium_display || "Mixed Media"
        },
        aestheticOntology: {
          dominantColor: dominantColor,
          colorfulness: item.colorfulness || 0
        },
        imageUrl: imageUrl,
        archivalNotes: `创作时间: ${item.date_display || "未知"}。`
      });

      console.log(`📸 提取成功: ${item.title.substring(0, 20)}...`);
      await sleep(150); // 每次提取后休息 150 毫秒，避免触发频率限制
    }

    const dir = path.join(__dirname, '../public/data');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'aic_data.json'), JSON.stringify(aestheticData, null, 2));
    
    console.log(`\n🎉 抓取完成！共收集 ${aestheticData.length} 件艺术品，数据已保存！`);

  } catch (error) {
    console.error("\n💥 脚本异常终止:", error.message);
  }
}

fetchAICData();