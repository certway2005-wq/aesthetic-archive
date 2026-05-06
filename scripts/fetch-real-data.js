const fs = require('fs');
const path = require('path');
const realObjectIds = [159324, 157080, 156172, 81467]; 

async function fetchMetData() {
  console.log("🏛️ 开始从 The Met API 抓取真实文物数据...");
  const archiveData = [];
  for (const id of realObjectIds) {
    try {
      const response = await fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`);
      const data = await response.json();
      archiveData.push({
        id: `MET-${data.objectID}`,
        basicInfo: {
          name: data.title || "未命名藏品",
          category: data.objectName.includes("Dress") ? "Bottom" : data.objectName.includes("Jacket") ? "Outerwear" : "Shoes",
          brandOrOrigin: data.culture || data.country || "Unknown Origin"
        },
        physicalAttributes: {
          material: data.medium || "未知材质",
          texture: data.medium.includes("silk") ? "Glossy" : "Matte", 
          tactility: data.medium.includes("leather") ? "Hard" : "Soft"
        },
        aestheticOntology: {
          visualWeight: data.objectName.includes("Boots") ? 5 : 2,
          skinExposureLevel: data.objectName.includes("Dress") ? "High" : "Low",
          colorSeason: "Winter",
          kibbeLine: "Mixed"
        },
        archivalNotes: `真实藏品年份: ${data.objectDate || "未知"}。档案链接: ${data.objectURL}`
      });
      console.log(`✅ 成功抓取: ${data.title}`);
    } catch (error) {
      console.error(`抓取 ID ${id} 失败:`, error);
    }
  }
  const dir = path.join(__dirname, '../public/data'); 
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'archive_data.json'), JSON.stringify(archiveData, null, 2));
  console.log("🎉 真实数据已保存至 public/data/archive_data.json！");
}
fetchMetData();