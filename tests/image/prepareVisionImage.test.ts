import assert from 'node:assert/strict';
import test from 'node:test';

import {
  prepareVisionImage,
  type VisionImageDependencies,
} from '../../app/lib/image/prepareVisionImage';

const imageFile = (type = 'image/png') => ({ type } as File);

const makeDependencies = (outputs: string[]) => {
  const calls: Array<unknown> = [];
  let outputIndex = 0;
  const dependencies: VisionImageDependencies = {
    createObjectURL: () => {
      calls.push('create');
      return 'blob:test-image';
    },
    revokeObjectURL: (url: string) => calls.push(['revoke', url]),
    loadImage: async (url: string) => {
      calls.push(['load', url]);
      return { naturalWidth: 2400, naturalHeight: 1200 };
    },
    createCanvas: (width: number, height: number) => {
      calls.push(['canvas', width, height]);
      return {
        context: {
          set fillStyle(value: string) { calls.push(['fillStyle', value]); },
          fillRect: (...args: number[]) => calls.push(['fillRect', ...args]),
          drawImage: (...args: unknown[]) => calls.push(['drawImage', ...args.slice(1)]),
        },
        toDataURL: (type: string, quality: number) => {
          calls.push(['toDataURL', type, quality]);
          return outputs[Math.min(outputIndex++, outputs.length - 1)];
        },
      };
    },
  };
  return { dependencies, calls };
};

test('prepares a white-background JPEG with a 1600px maximum edge', async () => {
  const { dependencies, calls } = makeDependencies(['data:image/jpeg;base64,small']);

  const result = await prepareVisionImage(imageFile(), dependencies);

  assert.equal(result, 'data:image/jpeg;base64,small');
  assert.deepEqual(calls.find((entry) => Array.isArray(entry) && entry[0] === 'canvas'), [
    'canvas', 1600, 800,
  ]);
  assert.equal(calls.some((entry) => Array.isArray(entry) && entry[0] === 'fillStyle' && entry[1] === '#ffffff'), true);
  assert.equal(calls.some((entry) => Array.isArray(entry) && entry[0] === 'toDataURL' && entry[2] === 0.82), true);
  assert.deepEqual(calls.at(-1), ['revoke', 'blob:test-image']);
});

test('retries at 1280px and lower quality when the first JPEG is too large', async () => {
  const oversized = `data:image/jpeg;base64,${'A'.repeat(2.5 * 1024 * 1024 + 1)}`;
  const { dependencies, calls } = makeDependencies([
    oversized,
    'data:image/jpeg;base64,smaller',
  ]);

  const result = await prepareVisionImage(imageFile(), dependencies);

  assert.equal(result, 'data:image/jpeg;base64,smaller');
  assert.equal(calls.some((entry) => Array.isArray(entry) && entry[0] === 'canvas' && entry[1] === 1280 && entry[2] === 640), true);
  assert.equal(calls.some((entry) => Array.isArray(entry) && entry[0] === 'toDataURL' && entry[2] === 0.72), true);
  assert.deepEqual(calls.at(-1), ['revoke', 'blob:test-image']);
});

test('rejects an image that remains over the client payload limit', async () => {
  const oversized = `data:image/jpeg;base64,${'A'.repeat(2.5 * 1024 * 1024 + 1)}`;
  const { dependencies, calls } = makeDependencies([oversized, oversized]);

  await assert.rejects(
    () => prepareVisionImage(imageFile(), dependencies),
    /图片处理后仍然太大/,
  );
  assert.deepEqual(calls.at(-1), ['revoke', 'blob:test-image']);
});

test('rejects unsupported files before creating an object URL', async () => {
  const { dependencies, calls } = makeDependencies(['data:image/jpeg;base64,small']);

  await assert.rejects(
    () => prepareVisionImage(imageFile('application/pdf'), dependencies),
    /请选择图片文件/,
  );
  assert.deepEqual(calls, []);
});

test('maps browser decode failures to a readable image-format error and revokes the URL', async () => {
  const { dependencies, calls } = makeDependencies(['data:image/jpeg;base64,small']);
  dependencies.loadImage = async () => {
    throw new Error('decode failed');
  };

  await assert.rejects(
    () => prepareVisionImage(imageFile('image/heic'), dependencies),
    /换一张 JPG、PNG 或 WebP 图片/,
  );
  assert.deepEqual(calls.at(-1), ['revoke', 'blob:test-image']);
});
