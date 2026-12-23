// 同步 HowToCook 菜谱到参考菜谱库，并转换成我们仓库的风格。
// 用法：node scripts/sync-howtocook.mjs [--source <本地 HowToCook 克隆目录>]
// 不带 --source 时用 partial clone 只拉 dishes/ 下的 Markdown（不拉图片）。
// 产物：
//   reference/howtocook/<category>/<slug>.md   转换后的菜谱（仓库里看）
//   public/reference/index.json                列表索引（站点懒加载）
//   public/reference/details/<slug>.json       详情正文 HTML（站点按需 fetch）
// 转换只重组结构：用量、火候、时间数字原样保留，不编造。
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const UPSTREAM = 'Anduin2017/HowToCook'
const CATEGORIES = {
  meat_dish: '荤菜', aquatic: '水产', vegetable_dish: '素菜', staple: '主食',
  soup: '汤', breakfast: '早餐', dessert: '甜品', drink: '饮品',
  condiment: '酱料', 'semi-finished': '半成品',
}
const EXCLUDE = /(^dishes\/template\/|(^|\/)(README|template|模板)[^/]*\.md$)/i

function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts })
}

// ---------- 取上游 Markdown（只读文本，不克隆不执行上游内容） ----------
async function fetchUpstream() {
  const srcIdx = process.argv.indexOf('--source')
  if (srcIdx > -1) {
    const dir = process.argv[srcIdx + 1]
    const files = []
    const walk = (d) => {
      for (const name of readdirSync(d)) {
        const p = join(d, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (name.endsWith('.md')) {
          files.push({ path: relative(dir, p), text: readFileSync(p, 'utf8') })
        }
      }
    }
    walk(join(dir, 'dishes'))
    return { commit: 'local', files }
  }
  const api = async (path) => {
    const res = await fetch(`https://api.github.com/repos/${UPSTREAM}/${path}`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'chenxi-kitchen-sync' },
    })
    if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status}`)
    return res.json()
  }
  const head = await api('commits/master')
  const rootTree = await api(`git/trees/${head.sha}`)
  const dishesSha = rootTree.tree.find((t) => t.path === 'dishes')?.sha
  const tree = await api(`git/trees/${dishesSha}?recursive=1`)
  if (tree.truncated) throw new Error('上游目录树被截断，同步中止')
  const paths = tree.tree
    .filter((t) => t.type === 'blob' && t.path.endsWith('.md'))
    .map((t) => `dishes/${t.path}`)
  const files = []
  const CONC = 12
  for (let i = 0; i < paths.length; i += CONC) {
    const batch = paths.slice(i, i + CONC)
    const texts = await Promise.all(batch.map(async (path) => {
      const url = `https://raw.githubusercontent.com/${UPSTREAM}/${head.sha}/${path.split('/').map(encodeURIComponent).join('/')}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`拉取失败 ${path}: ${res.status}`)
      return res.text()
    }))
    batch.forEach((path, j) => files.push({ path, text: texts[j] }))
    process.stderr.write(`\r拉取 ${files.length}/${paths.length}`)
  }
  process.stderr.write('\n')
  return { commit: head.sha, files }
}

// ---------- 解析原文 ----------
function splitSections(text) {
  const sections = []
  let cur = { heading: '', lines: [] }
  sections.push(cur)
  for (const line of text.split('\n')) {
    const m = line.match(/^##\s+(.+)$/)
    if (m) { cur = { heading: m[1].trim(), lines: [] }; sections.push(cur) }
    else cur.lines.push(line)
  }
  return sections
}
const listItems = (lines) =>
  lines.map((l) => l.match(/^\s*[-*+]\s+(.*)$/)?.[1]?.trim()).filter(Boolean)

function convert(file) {
  const { path, text } = file
  const category = path.split('/')[1]
  const categoryLabel = CATEGORIES[category] || category
  const titleMatch = text.match(/^#\s+(.+)$/m)
  let title = (titleMatch?.[1] || path.split('/').pop().replace(/\.md$/, ''))
    .replace(/的做法$/, '').trim()
  const stars = (text.match(/预估烹饪难度[：:]\s*(★+)/)?.[1] || '').length
  const difficulty = !stars ? '' : stars <= 2 ? '简单' : stars === 3 ? '中等' : '费功夫'
  const calories = text.match(/预估卡路里[：:]\s*([\d.]+)\s*大卡/)?.[1] || ''
  const slug = `ref-${category}-${createHash('sha1').update(path).digest('hex').slice(0, 8)}`
  const sourceUrl = `https://github.com/${UPSTREAM}/blob/master/${path.split('/').map(encodeURIComponent).join('/')}`
  const rawBase = `https://cdn.jsdelivr.net/gh/${UPSTREAM}@master/${path.split('/').slice(0, -1).map(encodeURIComponent).join('/')}/`

  const sections = splitSections(text)
  const find = (...names) => sections.find((s) => names.some((n) => s.heading.includes(n)))
  const introSec = sections[0]
  const intro = introSec.lines
    .filter((l) => l.trim() && !l.startsWith('#') && !/预估(烹饪难度|卡路里)/.test(l))
    .join(' ').replace(/!\[[^\]]*\]\([^)]+\)/g, '').replace(/\s+/g, ' ').trim()
  const introShort = intro.split(/(?<=。)/).slice(0, 2).join('')

  const fixImages = (md) => md.replace(/!\[([^\]]*)\]\((?!https?:\/\/)([^)]+)\)/g,
    (_, alt, src) => `![${alt}](${rawBase}${src.split('/').map(encodeURIComponent).join('/')})`)
  const calcItems = listItems(find('计算')?.lines || [])
  const rawItems = listItems(find('必备原料')?.lines || [])
  const calcNote = (find('计算')?.lines || [])
    .filter((l) => l.trim() && !/^\s*[-*]\s+/.test(l) && !/^总量[：:]?$/.test(l.trim()))
    .join(' ').trim()
  const ingredients = calcItems.length
    ? [...calcItems, ...rawItems.filter((r) => !calcItems.some((c) => c.includes(r) || r.includes(c.split(/[\s\d]/)[0])))]
    : rawItems

  const opsSec = find('操作')
  let prepLines = []
  let stepLines = opsSec ? [...opsSec.lines] : []
  // 操作里明确的「预处理/准备」小节拆到准备，其余不硬拆
  const prepIdx = stepLines.findIndex((l) => /^###\s+.*(预处理|准备)/.test(l))
  if (prepIdx > -1) {
    let end = stepLines.findIndex((l, i) => i > prepIdx && /^###\s+/.test(l))
    if (end === -1) end = stepLines.length
    const rest = [...stepLines.slice(0, prepIdx), ...stepLines.slice(end)]
    if (/^\d+\.\s/m.test(rest.join('\n'))) {
      prepLines = stepLines.slice(prepIdx + 1, end)
      stepLines = rest
    }
  }
  const stepsMd = fixImages(stepLines.join('\n').trim())
  const tipsSec = find('附加内容')
  const tipsMd = tipsSec ? fixImages(tipsSec.lines.join('\n').trim()) : ''
  // 其他未知小节原样保留，不丢内容
  const known = ['必备原料', '计算', '操作', '附加内容']
  const extra = sections.slice(1)
    .filter((s) => s.heading && !known.some((n) => s.heading.includes(n)))
    .map((s) => `## ${s.heading}\n\n${fixImages(s.lines.join('\n').trim())}`)

  const tags = [categoryLabel]
  const body = [
    `# ${title}`,
    '',
    introShort || intro,
    '',
    '## 食材',
    '',
    ...(calcNote ? [calcNote, ''] : []),
    ...ingredients.map((i) => `- ${fixImages(i)}`),
    ...(prepLines.some((l) => l.trim()) ? ['', '## 准备', '', fixImages(prepLines.join('\n').trim())] : []),
    '',
    '## 步骤',
    '',
    stepsMd,
    ...(tipsMd ? ['', '## 火候要点', '', tipsMd] : []),
    ...extra.flatMap((e) => ['', e]),
    '',
    '---',
    '',
    `> 参考菜谱，来源 [HowToCook](${sourceUrl})（Unlicense），尚未在家实测，用量以原文为准。`,
    '',
  ].join('\n')

  const fm = [
    '---',
    `title: ${title}`,
    `slug: ${slug}`,
    `tags: [${tags.join(', ')}]`,
    `difficulty: ${difficulty}`,
    `calories: ${calories}`,
    'status: 参考',
    `source: HowToCook`,
    `source_url: ${sourceUrl}`,
    '---',
    '',
  ].join('\n')

  const cover = body.match(/!\[[^\]]*\]\((https:\/\/cdn\.jsdelivr[^)]+)\)/)?.[1] || ''
  return {
    slug, title, category, categoryLabel, difficulty, calories, cover,
    stars, ingredients, body, markdown: fm + body, sourceUrl,
    excerpt: introShort.slice(0, 90),
    stepCount: (stepsMd.match(/^\d+\.\s/gm) || []).length,
  }
}

// ---------- 主流程 ----------
const { commit, files } = await fetchUpstream()
const excluded = []
const recipes = []
for (const f of files) {
  if (EXCLUDE.test(f.path) || !/##\s*(操作|必备原料)/.test(f.text)) {
    excluded.push(f.path)
    continue
  }
  recipes.push(convert(f))
}
recipes.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title, 'zh'))

const refDir = join(ROOT, 'reference/howtocook')
const pubDir = join(ROOT, 'public/reference')
rmSync(refDir, { recursive: true, force: true })
rmSync(pubDir, { recursive: true, force: true })
mkdirSync(join(pubDir, 'details'), { recursive: true })

const index = []
for (const r of recipes) {
  mkdirSync(join(refDir, r.category), { recursive: true })
  writeFileSync(join(refDir, r.category, `${r.slug}.md`), r.markdown)
  let html = marked.parse(r.body.replace(/^#\s+.*\n/, ''))
  html = html.replace(/<img src="https:\/\/cdn\.jsdelivr\.net\/gh\/Anduin2017\/HowToCook@master\/([^"]+)"/g,
    (_, path) => `<img loading="lazy" decoding="async" data-fallback="https://raw.githubusercontent.com/Anduin2017/HowToCook/master/${path}" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src=this.dataset.fallback}else{this.outerHTML='&lt;span class=&quot;img-placeholder&quot;&gt;图片暂时加载不出来&lt;/span&gt;'}" src="https://cdn.jsdelivr.net/gh/Anduin2017/HowToCook@master/${path}"`)
  writeFileSync(join(pubDir, 'details', `${r.slug}.json`), JSON.stringify({
    slug: r.slug, title: r.title, category: r.category, categoryLabel: r.categoryLabel,
    difficulty: r.difficulty, calories: r.calories, sourceUrl: r.sourceUrl, html,
    steps: [...r.body.matchAll(/^\d+\.\s+(.+)$/gm)]
      .map((m) => m[1].replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim())
      .filter(Boolean),
  }))
  index.push({
    slug: r.slug, title: r.title, category: r.category, categoryLabel: r.categoryLabel,
    difficulty: r.difficulty, calories: r.calories, excerpt: r.excerpt,
    cover: r.cover,
    coverFallback: r.cover.replace('https://cdn.jsdelivr.net/gh/Anduin2017/HowToCook@master/', 'https://raw.githubusercontent.com/Anduin2017/HowToCook/master/'),
    search: `${r.title} ${r.ingredients.join(' ')}`.toLowerCase(),
  })
}
const today = new Date().toISOString().slice(0, 10)
writeFileSync(join(pubDir, 'index.json'), JSON.stringify({
  source: UPSTREAM, commit, syncedAt: today, count: recipes.length, recipes: index,
}))
const byCat = {}
for (const r of recipes) byCat[r.categoryLabel] = (byCat[r.categoryLabel] || 0) + 1
console.log(JSON.stringify({
  commit, syncedAt: today, totalMd: files.length,
  imported: recipes.length, excluded: excluded.length, excludedFiles: excluded, byCat,
}, null, 2))
