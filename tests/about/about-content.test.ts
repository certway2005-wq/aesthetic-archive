import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readSource = (path: string) => readFileSync(path, 'utf8');

const page = readSource('app/about/page.tsx');
const currentDemos = readSource('app/about/CurrentFeatureDemos.tsx');
const conceptPreviews = readSource('app/about/ConceptPreviews.tsx');
const guide = readSource('app/guide/FirstVisitGuide.tsx');
const siteShell = readSource('app/SiteShell.tsx');
const aboutCopy = [page, currentDemos, conceptPreviews].join('\n');

test('about no longer presents AI entry or multi-wardrobe as unfinished', () => {
  assert.equal(aboutCopy.includes('正式多衣橱功能尚未接入'), false);
  assert.equal(aboutCopy.includes('这里还没做成真正的多衣橱'), false);
  assert.equal(aboutCopy.includes('离我最初想的“说一句就记下来”还有一段距离'), false);
  assert.equal(aboutCopy.includes('现在录一件衣服还要自己填不少信息'), false);
  assert.equal(aboutCopy.includes('暂未接入真实衣物解析'), false);
});

test('Personal Gallery explains confirmed AI entry and wardrobe relationships', () => {
  for (const phrase of ['自然语言', '用户确认后', '多衣橱', '一起用', '可借', '参考', 'Victor', 'Irene']) {
    assert.equal(aboutCopy.includes(phrase), true, `missing Personal Gallery phrase: ${phrase}`);
  }
});

test('AI Assistant explains Wang Xiaoli and visible isolated wardrobe context', () => {
  for (const phrase of ['王小丽', '衣橱上下文', '隔离', '这次参考了什么']) {
    assert.equal(aboutCopy.includes(phrase), true, `missing AI Assistant phrase: ${phrase}`);
  }
});

test('future section keeps relationship, comparison, and long-term questions', () => {
  for (const phrase of ['衣橱里的关系', '跨衣橱比较', '长期变化']) {
    assert.equal(conceptPreviews.includes(phrase), true, `missing future direction: ${phrase}`);
  }
});

test('onboarding keeps the secondary about entry out of primary navigation', () => {
  assert.equal(guide.includes('href="/about"'), true);
  assert.equal(guide.includes('查看完整设计说明 →'), true);
  assert.equal(siteShell.includes('href="/about"'), false);
});

test('onboarding titles describe current entry and multi-wardrobe capabilities', () => {
  assert.equal(guide.includes('这里还只是一个想法'), false);
  assert.equal(guide.includes('也许还可以有别的衣橱'), false);
  assert.equal(guide.includes('先从一件衣服开始'), true);
  assert.equal(guide.includes('衣橱也可以属于不同的生活片段'), true);
});

test('onboarding keeps nine screens in the original order', () => {
  const screenNumbers = Array.from(
    guide.matchAll(/<ScreenLabel number="(\d{2})"/g),
    (match) => match[1],
  );

  assert.deepEqual(screenNumbers, ['01', '02', '03', '04', '05', '06', '07', '08', '09']);
});
