const fs = require('fs');
const path = require('path');

async function fetchCMAData() {
  console.log("🏛️ 启动克利夫兰艺术博物馆 (CMA) 高速抓取引擎...");
  try {
    // 💡 直接抓取“现代欧洲绘画与雕塑”部门的 50 件带图藏品，无须任何伪装！
    const response = await fetch('https://openaccess-api.clevelandart.org/api/artworks/?has_image=1&limit=50&department=Modern European Painting and Sculpture');
    
    if (!response.ok) throw new Error(`API 报错: ${response.status}`);
    
    const data = await response.json();
    const galleryData = [];

    for (const item of data.data) {
      // 确保图片 URL 存在
      if (!item.images || !item.images.web || !item.images.web.url) continue;

      galleryData.push({
        id: `CMA-${item.id}`,
        source: 'cma_archive',
        basicInfo: {
          name: item.title || "未命名",
          artist: item.creators?.[0]?.description || "Unknown Artist",
          category: "Modern Art"
        },
        physicalAttributes: {
          // 提取创作材质，比如 "Oil on canvas"
          material: item.technique || "Mixed Media"
        },
        // 💡 CMA 的高质量 CDN 图片，极少被网络屏蔽
        imageUrl: item.images.web.url,
        archivalNotes: `创作年份: ${item.creation_date || "未知"}。来源: Cleveland Museum of Art`
      });
    }

    // 保存为新的 JSON 文件
    const dir = path.join(__dirname, '../public/data');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'cma_data.json'), JSON.stringify(galleryData, null, 2));
    
    console.log(`\n🎉 抓取成功！完美获取 ${galleryData.length} 件现代艺术品。`);
    console.log(`📂 数据已保存至: public/data/cma_data.json`);

  } catch (error) {
    console.error("💥 抓取失败:", error);
  }
}

fetchCMAData();