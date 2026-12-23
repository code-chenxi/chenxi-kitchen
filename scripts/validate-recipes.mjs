// 校验 recipes/*.md 的 frontmatter 与结构，CI 与 npm test 共用。
// 用法：node scripts/validate-recipes.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFrontmatter } from '../src/lib/parse.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

export function validateRecipe(filename, raw, fileExists = () => true) {
  const errors = []
  const { meta, body } = parseFrontmatter(raw)
  const slug = filename.replace(/\.md$/, '')
  for (const field of ['title', 'slug', 'tags', 'time', 'servings', 'difficulty', 'cleanup', 'status']) {
    if (!meta[field] || (Array.isArray(meta[field]) && !meta[field].length)) {
      errors.push(`${filename}: 缺 ${field}`)
    }
  }
  if (meta.slug && meta.slug !== slug) errors.push(`${filename}: slug 与文件名不一致`)
  if (!['待尝试', '已实测'].includes(meta.status)) errors.push(`${filename}: status 只能是待尝试/已实测`)
  if (!['简单', '中等', '费功夫'].includes(meta.difficulty)) errors.push(`${filename}: difficulty 取值不对`)
  if (!['好洗', '一般', '费劲'].includes(meta.cleanup)) errors.push(`${filename}: cleanup 取值不对`)
  const times = parseInt(meta.times_cooked || '0', 10)
  if (meta.status === '已实测' && !(times > 0)) errors.push(`${filename}: 已实测但 times_cooked 不是正数`)
  if (meta.status === '已实测' && !/^\d{4}-\d{2}-\d{2}$/.test(meta.last_cooked || '')) {
    errors.push(`${filename}: 已实测但 last_cooked 不是 YYYY-MM-DD`)
  }
  if (meta.rating && !(Number(meta.rating) >= 0 && Number(meta.rating) <= 5)) {
    errors.push(`${filename}: rating 超出 0-5`)
  }
  if (meta.cover && !fileExists(meta.cover)) errors.push(`${filename}: cover 图片不存在 ${meta.cover}`)
  for (const sec of ['## 食材', '## 步骤']) {
    if (!body.includes(sec)) errors.push(`${filename}: 正文缺 ${sec}`)
  }
  return errors
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = join(ROOT, 'recipes')
  const all = []
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
    const raw = readFileSync(join(dir, f), 'utf8')
    all.push(...validateRecipe(f, raw, (cover) => existsSync(join(dir, cover))))
  }
  if (all.length) {
    console.error(all.join('\n'))
    process.exit(1)
  }
  console.log(`recipes 校验通过：${readdirSync(dir).filter((x) => x.endsWith('.md')).length} 篇`)
}
