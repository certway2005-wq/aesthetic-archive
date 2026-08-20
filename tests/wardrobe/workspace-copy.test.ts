import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspace = readFileSync('app/wardrobe/WardrobeWorkspace.tsx', 'utf8');

test('wardrobe quietly explains that its data belongs to this browser', () => {
  assert.equal(workspace.includes('衣橱数据仅保存在当前浏览器，不会自动同步到其他设备。'), true);
  for (const unsupportedClaim of ['云端同步', '账号同步', '绝对安全']) {
    assert.equal(workspace.includes(unsupportedClaim), false);
  }
});

test('wardrobe keeps its primary write actions beside the privacy note', () => {
  for (const testId of ['new-wardrobe-button', 'edit-wardrobe-button', 'new-item-button']) {
    assert.equal(workspace.includes(`data-testid="${testId}"`), true);
  }
});
