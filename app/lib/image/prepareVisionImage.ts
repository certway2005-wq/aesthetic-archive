export const MAX_VISION_IMAGE_LENGTH = Math.floor(2.5 * 1024 * 1024);

interface LoadedImage {
  naturalWidth: number;
  naturalHeight: number;
}

interface VisionCanvasContext {
  fillStyle: string;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  drawImage: (image: unknown, dx: number, dy: number, width: number, height: number) => void;
}

interface VisionCanvas {
  context: VisionCanvasContext;
  toDataURL: (type: string, quality: number) => string;
}

export interface VisionImageDependencies {
  createObjectURL: (file: File) => string;
  revokeObjectURL: (url: string) => void;
  loadImage: (url: string) => Promise<LoadedImage>;
  createCanvas: (width: number, height: number) => VisionCanvas;
}

const browserDependencies = (): VisionImageDependencies => ({
  createObjectURL: (file) => URL.createObjectURL(file),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
  loadImage: (url) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image decode failed'));
    image.src = url;
  }),
  createCanvas: (width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法处理这张图片，请换一张图片。');
    return {
      context: {
        get fillStyle() {
          return typeof context.fillStyle === 'string' ? context.fillStyle : '#ffffff';
        },
        set fillStyle(value: string) {
          context.fillStyle = value;
        },
        fillRect: (x, y, drawWidth, drawHeight) => {
          context.fillRect(x, y, drawWidth, drawHeight);
        },
        drawImage: (image, dx, dy, drawWidth, drawHeight) => {
          context.drawImage(image as CanvasImageSource, dx, dy, drawWidth, drawHeight);
        },
      },
      toDataURL: (type, quality) => canvas.toDataURL(type, quality),
    };
  },
});

const dimensionsWithin = (
  image: LoadedImage,
  maximumEdge: number,
): { width: number; height: number } => {
  const longestEdge = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = longestEdge > maximumEdge ? maximumEdge / longestEdge : 1;
  return {
    width: Math.max(1, Math.round(image.naturalWidth * scale)),
    height: Math.max(1, Math.round(image.naturalHeight * scale)),
  };
};

const renderJpeg = (
  image: LoadedImage,
  maximumEdge: number,
  quality: number,
  dependencies: VisionImageDependencies,
): string => {
  const { width, height } = dimensionsWithin(image, maximumEdge);
  const canvas = dependencies.createCanvas(width, height);
  canvas.context.fillStyle = '#ffffff';
  canvas.context.fillRect(0, 0, width, height);
  canvas.context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
};

export const prepareVisionImage = async (
  file: File,
  providedDependencies?: VisionImageDependencies,
): Promise<string> => {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件。');
  }

  const dependencies = providedDependencies ?? browserDependencies();
  const objectUrl = dependencies.createObjectURL(file);
  try {
    let image: LoadedImage;
    try {
      image = await dependencies.loadImage(objectUrl);
    } catch {
      throw new Error('这张图片暂时无法识别，请换一张 JPG、PNG 或 WebP 图片。');
    }

    const firstAttempt = renderJpeg(image, 1600, 0.82, dependencies);
    if (firstAttempt.length <= MAX_VISION_IMAGE_LENGTH) return firstAttempt;

    const secondAttempt = renderJpeg(image, 1280, 0.72, dependencies);
    if (secondAttempt.length <= MAX_VISION_IMAGE_LENGTH) return secondAttempt;

    throw new Error('图片处理后仍然太大，请换一张尺寸更小的图片。');
  } finally {
    dependencies.revokeObjectURL(objectUrl);
  }
};
