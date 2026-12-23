// 数据层：构建时扫描 recipes/*.md 解析 frontmatter，assets/ 图片走 Vite 打包。
// 以后加一道菜 = 往 recipes/ 加一个 Markdown（图片放 assets/<slug>/），页面自动出现。
import { marked } from 'marked'
import { parseFrontmatter, firstParagraph, parseTimers, parseIngredients, sectionId } from './lib/parse.js'
export { sectionId, scaleIngredient } from './lib/parse.js'

const rawRecipes = import.meta.glob('../recipes/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const assetUrls = import.meta.glob('../assets/**/*.{jpg,jpeg,png,webp,gif}', {
  import: 'default',
  eager: true,
})

// '../assets/x/step-1.jpg' -> 打包后 URL
function assetUrl(relPath) {
  const key = relPath.replace(/^\.\.\//, '../')
  return assetUrls[key] || relPath
}

function parseSteps(body) {
  const m = body.match(/##\s*步骤\s*\n([\s\S]*?)(?=\n##\s|$)/)
  if (!m) return []
  const steps = []
  let cur = null
  for (const line of m[1].split('\n')) {
    const item = line.match(/^\d+\.\s+(.*)$/)
    if (item) {
      cur = { text: item[1].trim(), images: [] }
      steps.push(cur)
      continue
    }
    const img = line.match(/!\[([^\]]*)\]\(([^)]+)\)/)
    if (img && cur) cur.images.push({ alt: img[1], src: assetUrl(img[2]) })
    else if (cur && line.trim()) cur.text += line.trim()
  }
  return steps.map((s) => ({
    ...s,
    html: marked.parseInline(s.text),
    timers: parseTimers(s.text),
  }))
}

function buildRecipe(path, raw) {
  const { meta, body } = parseFrontmatter(raw)
  const slug = meta.slug || path.split('/').pop().replace(/\.md$/, '')
  // 去掉一级标题（详情页自己渲染标题）
  const content = body.trim().replace(/^#\s+.*\n/, '').trim()
  const images = [...content.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map((m) => ({
    alt: m[1],
    src: assetUrl(m[2]),
  }))
  const minutes = parseInt((meta.time || '').match(/\d+/)?.[0] || '', 10)
  return {
    slug,
    title: meta.title || slug,
    tags: Array.isArray(meta.tags) ? meta.tags : [],
    time: meta.time || '',
    minutes: Number.isNaN(minutes) ? null : minutes,
    servings: meta.servings || '',
    difficulty: meta.difficulty || '',
    cleanup: meta.cleanup || '',
    status: meta.status || '待尝试',
    timesCooked: parseInt(meta.times_cooked || '0', 10) || 0,
    rating: meta.rating ? Number(meta.rating) : null,
    lastCooked: meta.last_cooked || '',
    excerpt: firstParagraph(content),
    cover: meta.cover ? assetUrl(meta.cover) : images[0]?.src || null,
    images,
    steps: parseSteps(content),
    ingredients: parseIngredients(content),
    body: content,
    placeholder: false,
  }
}

const parsed = Object.entries(rawRecipes).map(([path, raw]) => buildRecipe(path, raw))

// 蒜香鸡翅：README 待尝试里挂着、还没写配方文件，先占位卡片；
// 等 recipes/ 里有了它的文件，这张占位自动消失。
const PLACEHOLDERS = [
  {
    slug: 'garlic-chicken-wings',
    title: '蒜香鸡翅',
    tags: ['鸡肉', '待尝试'],
    time: '',
    minutes: null,
    servings: '',
    difficulty: '',
    cleanup: '',
    status: '待尝试',
    timesCooked: 0,
    rating: null,
    lastCooked: '',
    excerpt: '想做还没做，配方还没写。做完回来补食材、步骤和实拍图。',
    cover: null,
    images: [],
    steps: [],
    ingredients: [],
    body: '',
    placeholder: true,
  },
]

export const recipes = [
  ...parsed,
  ...PLACEHOLDERS.filter((p) => !parsed.some((r) => r.slug === p.slug)),
].sort((a, b) => {
  if (a.placeholder !== b.placeholder) return a.placeholder ? 1 : -1
  if (a.status !== b.status) return a.status === '已实测' ? -1 : 1
  return (b.lastCooked || '').localeCompare(a.lastCooked || '')
})

export const allTags = [...new Set(recipes.flatMap((r) => r.tags))]

// 把正文 Markdown 渲染成 HTML，图片路径换成打包 URL；
// 做菜模式时把「步骤」一节抽出来单独渲染勾选清单。
export function renderBody(recipe, { omitSteps = false } = {}) {
  let md = recipe.body
  if (omitSteps) {
    md = md.replace(/##\s*步骤\s*\n[\s\S]*?(?=\n##\s|$)/, '\n<!--STEPS-->\n')
  }
  md = md.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => `![${alt}](${assetUrl(src)})`)
  const renderer = new marked.Renderer()
  renderer.heading = ({ tokens, depth }) => {
    const text = tokens.map((t) => t.raw || '').join('')
    const inner = marked.parseInline(text)
    return depth === 2
      ? `<h2 id="${sectionId(text)}">${inner}</h2>\n`
      : `<h${depth}>${inner}</h${depth}>\n`
  }
  const html = marked.parse(md, { renderer })
  if (!omitSteps) return { before: html, after: '' }
  const [before, after] = html.split('<!--STEPS-->')
  return { before: before || '', after: after || '' }
}

export function searchText(recipe) {
  return [recipe.title, recipe.tags.join(' '), recipe.excerpt, recipe.body]
    .join(' ')
    .toLowerCase()
}

export function tocOf(recipe) {
  return [...recipe.body.matchAll(/^##\s+(.+)$/gm)].map((m) => ({
    text: m[1].trim(),
    id: sectionId(m[1]),
  }))
}

export function renderSegments(recipe, omitSections = []) {
  let md = recipe.body
  for (const name of omitSections) {
    md = md.replace(
      new RegExp(`##\\s*${name}\\s*\\n[\\s\\S]*?(?=\\n##\\s|$)`),
      `\n<!--SECTION:${name}-->\n`,
    )
  }
  md = md.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => `![${alt}](${assetUrl(src)})`)
  const renderer = new marked.Renderer()
  renderer.heading = ({ tokens, depth }) => {
    const text = tokens.map((t) => t.raw || '').join('')
    const inner = marked.parseInline(text)
    return depth === 2 ? `<h2 id="${sectionId(text)}">${inner}</h2>\n` : `<h${depth}>${inner}</h${depth}>\n`
  }
  const html = marked.parse(md, { renderer })
  return html.split(/<!--SECTION:(.+?)-->/).map((part, i) =>
    i % 2 === 1 ? { type: 'section', name: part } : { type: 'html', html: part },
  ).filter((seg) => seg.type === 'section' || seg.html.trim())
}

export function baseServings(recipe) {
  const n = parseInt((recipe.servings || '').match(/\d+/)?.[0] || '2', 10)
  return Number.isNaN(n) || n < 1 ? 2 : n
}
