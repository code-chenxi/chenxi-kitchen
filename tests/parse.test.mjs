import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  parseFrontmatter, firstParagraph, parseTimers,
  parseIngredients, sectionId, scaleIngredient,
} from '../src/lib/parse.js'

test('frontmatter: tags 数组、空值、行尾注释', () => {
  const { meta, body } = parseFrontmatter(
    '---\ntitle: 测试菜\ntags: [鸡肉, 下饭菜]\nrating: \ntime: 约30分钟 # 含腌制\n---\n# 测试菜\n正文',
  )
  assert.equal(meta.title, '测试菜')
  assert.deepEqual(meta.tags, ['鸡肉', '下饭菜'])
  assert.equal(meta.rating, '')
  assert.equal(meta.time, '约30分钟')
  assert.ok(body.includes('正文'))
})

test('frontmatter: 无 frontmatter 时原样返回', () => {
  const { meta, body } = parseFrontmatter('# 标题\n正文')
  assert.deepEqual(meta, {})
  assert.ok(body.startsWith('# 标题'))
})

test('真实配方 frontmatter 可解析', () => {
  for (const f of ['teriyaki-onion-chicken-thigh', 'oil-blasted-shrimp', 'garlic-chicken-wings']) {
    const raw = readFileSync(new URL(`../recipes/${f}.md`, import.meta.url), 'utf8')
    const { meta } = parseFrontmatter(raw)
    assert.ok(meta.title, f)
    assert.equal(meta.slug, f)
    assert.ok(Array.isArray(meta.tags) && meta.tags.length)
  }
})

test('计时器: 区间取上限、秒与分钟', () => {
  assert.deepEqual(parseTimers('中火煎 4–5分钟，静置 3分钟'), [
    { label: '4–5分钟', seconds: 300 },
    { label: '3分钟', seconds: 180 },
  ])
  assert.deepEqual(parseTimers('焯水 30秒'), [{ label: '30秒', seconds: 30 }])
  assert.deepEqual(parseTimers('没有时长'), [])
})

test('食材分组解析', () => {
  const body = '## 食材\n\n**主料**\n- 鸡腿 2块\n- 洋葱 1个\n\n**照烧汁**\n- 生抽 3.5勺\n\n## 步骤\n1. 煎'
  const groups = parseIngredients(body)
  assert.equal(groups.length, 2)
  assert.equal(groups[0].name, '主料')
  assert.deepEqual(groups[0].items, ['鸡腿 2块', '洋葱 1个'])
  assert.deepEqual(groups[1].items, ['生抽 3.5勺'])
})

test('份量换算: 只缩放第一个数字，少许不动', () => {
  assert.equal(scaleIngredient('生抽 3.5勺', 2), '生抽 7勺')
  assert.equal(scaleIngredient('鲜虾约500g（带壳）', 0.5), '鲜虾约250g（带壳）')
  assert.equal(scaleIngredient('盐 少许', 2), '盐 少许')
  assert.equal(scaleIngredient('鸡腿 2块', 1), '鸡腿 2块')
})

test('章节锚点与摘要清理', () => {
  assert.equal(sectionId('食材'), 'sec-ingredients')
  assert.equal(sectionId('火候要点'), 'sec-tips')
  assert.equal(sectionId('其他'), 'sec-其他')
  const body = '# 菜名\n\n> 引用\n\n**好吃**的一道菜。2026-12-22 记录。\n\n## 食材'
  assert.equal(firstParagraph(body), '好吃的一道菜。')
})

test('参考库质量守卫: 食材有列表、步骤有编号、无相对图片', async () => {
  const { readdirSync, readFileSync: read } = await import('node:fs')
  const root = new URL('../reference/howtocook/', import.meta.url)
  const bad = []
  for (const cat of readdirSync(root)) {
    for (const f of readdirSync(new URL(`${cat}/`, root))) {
      const t = read(new URL(`${cat}/${f}`, root), 'utf8')
      const sec = (name) => t.match(new RegExp(`## ${name}\\n([\\s\\S]*?)(?=\\n## |\\n---|$)`))?.[1] || ''
      if (!/^- /m.test(sec('食材'))) bad.push(`${f} 食材`)
      if (!/^\d+\.\s/m.test(sec('步骤'))) bad.push(`${f} 步骤`)
      if (/!\[[^\]]*\]\((?!https?:\/\/)/.test(t)) bad.push(`${f} 相对图片`)
    }
  }
  assert.deepEqual(bad, [])
})

test('配方校验: 真实仓库全过，写错被拦', async () => {
  const { validateRecipe } = await import('../scripts/validate-recipes.mjs')
  const { readdirSync, readFileSync: read, existsSync } = await import('node:fs')
  const dir = new URL('../recipes/', import.meta.url)
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
    const raw = read(new URL(f, dir), 'utf8')
    assert.deepEqual(validateRecipe(f, raw, (c) => existsSync(new URL(c, dir))), [], f)
  }
  const bad = '---\ntitle: x\nslug: wrong\ntags: [a]\ntime: 1\nservings: 2\ndifficulty: 简单\ncleanup: 好洗\nstatus: 已实测\ntimes_cooked: 0\nrating: 9\n---\n# x\n'
  const errors = validateRecipe('right.md', bad)
  assert.ok(errors.length >= 4, errors.join(';'))
})
