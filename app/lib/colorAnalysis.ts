// 视觉显著性聚类算法（Visual Saliency Quantization）。
// 该函数同时供 Modern Art Archive 与 About 演示使用，保持两处计算结果一致。
export const extractPalette = (img: HTMLImageElement) => {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = 50;
    canvas.height = 50;
    ctx.drawImage(img, 0, 0, 50, 50);

    const data = ctx.getImageData(0, 0, 50, 50).data;
    const colorMap = new Map<string, { r: number; g: number; b: number; count: number }>();
    const step = 20;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = Math.round(data[i] / step) * step;
      const g = Math.round(data[i + 1] / step) * step;
      const b = Math.round(data[i + 2] / step) * step;
      const key = `${r},${g},${b}`;
      const current = colorMap.get(key);

      if (current) current.count += 1;
      else colorMap.set(key, { r, g, b, count: 1 });
    }

    const scoredColors = Array.from(colorMap.values()).map((color) => {
      const colorfulness = Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b);
      const brightness = (color.r + color.g + color.b) / 3;
      let saliencyMultiplier = 1 + colorfulness / 25;

      if (brightness < 45) saliencyMultiplier *= 0.1;
      if (brightness > 230) saliencyMultiplier *= 0.5;

      return { ...color, score: color.count * saliencyMultiplier };
    });

    scoredColors.sort((a, b) => b.score - a.score);
    const palette: typeof scoredColors = [];

    for (const color of scoredColors) {
      if (palette.length === 3) break;
      const isDistinct = palette.every((selected) => {
        const distance = Math.sqrt(
          Math.pow(color.r - selected.r, 2) +
          Math.pow(color.g - selected.g, 2) +
          Math.pow(color.b - selected.b, 2),
        );
        return distance >= 60;
      });
      if (isDistinct) palette.push(color);
    }

    if (palette.length < 3) {
      for (const color of scoredColors) {
        if (palette.length === 3) break;
        if (!palette.includes(color)) palette.push(color);
      }
    }

    const rgbToHsl = (r: number, g: number, b: number) => {
      const r1 = r / 255;
      const g1 = g / 255;
      const b1 = b / 255;
      const max = Math.max(r1, g1, b1);
      const min = Math.min(r1, g1, b1);
      let h = 0;
      let s = 0;
      const l = (max + min) / 2;

      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
          case r1:
            h = (g1 - b1) / d + (g1 < b1 ? 6 : 0);
            break;
          case g1:
            h = (b1 - r1) / d + 2;
            break;
          case b1:
            h = (r1 - g1) / d + 4;
            break;
        }
        h /= 6;
      }

      return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
    };

    return palette.map((color) => rgbToHsl(color.r, color.g, color.b));
  } catch {
    return ['hsl(0, 0%, 90%)', 'hsl(0, 0%, 80%)', 'hsl(0, 0%, 70%)'];
  }
};
