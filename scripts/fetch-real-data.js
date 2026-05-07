const fs = require('fs');
const path = require('path');

// 💡 辅助函数：生成随机延迟，模仿人类点击的不规则性
const sleep = (min, max) => {
  const ms = Math.floor(Math.random() * (max - min + 1) + min);
  return new Promise(resolve => setTimeout(resolve, ms));
};

// 💡 辅助函数：洗牌算法，打乱 ID 顺序，防止总是卡在同一个 ID
const shuffle = (array) => {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};

async function fetchMetData() {
  console.log("🕵️  潜行特工模式启动：开始低调采集数据...");

  try {
    const listResponse = await fetch('https://collectionapi.metmuseum.org/public/collection/v1/objects?departmentIds=9');
    if (!listResponse.ok) throw new Error(`列表获取失败: ${listResponse.status}`);
    
    const listData = await listResponse.json();
    // 随机挑选候选项，而不是死板地拿前 300 个
    let targetIds = shuffle(listData.objectIDs).slice(0, 500); 
    
    const archiveData = [];
    const MAX_ITEMS = 100; // 💡 建议先尝试 100 件，稳扎稳打

    for (const id of targetIds) {
      if (archiveData.length >= MAX_ITEMS) break;

      try {
        const response = await fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`);

        if (!response.ok) {
          if (response.status === 403 || response.status === 429) {
            console.error(`🚨 被发现了！状态码: ${response.status}。脚本将进入【深度睡眠】60秒...`);
            await sleep(60000, 65000); // 被封了就彻底躺平一分钟再试
            continue;
          }
          console.warn(`⏭️  ID ${id} 无法访问 (${response.status})，跳过...`);
          continue;
        }

        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) continue;

        const data = await response.json();
        if (!data || !data.primaryImageSmall) continue;

        archiveData.push({
          id: `MET-${data.objectID}`,
          source: 'archive',
          basicInfo: {
            name: data.title || "未命名馆藏",
            category: data.objectName?.includes("Dress") ? "Bottom" : "Clothing",
            brandOrOrigin: data.culture || data.country || "Archive Collection"
          },
          physicalAttributes: {
            material: data.medium || "Mixed Materials",
          },
          imageUrl: data.primaryImageSmall,
          archivalNotes: `真实藏品年份: ${data.objectDate || "未知"}。档案链接: ${data.objectURL}`
        });

        console.log(`📸 [${archiveData.length}/${MAX_ITEMS}] 成功搬运: ${data.title}`);

        // 💡 重点：把延迟拉长到 1-2 秒之间的随机值
        await sleep(1000, 2000);

      } catch (innerError) {
        console.error(`❌ 意外错误 ID ${id}:`, innerError.message);
      }
    }

    const dir = path.join(__dirname, '../public/data');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'archive_data.json'), JSON.stringify(archiveData, null, 2));

    console.log(`\n🎉 任务完成！共收集 ${archiveData.length} 件精美馆藏。`);

  } catch (error) {
    console.error("💥 脚本崩溃:", error.message);
  }
}

fetchMetData();