// 纯解析函数（无 Vite 依赖，可被 node --test 直接测）。

export function parseFrontmatter(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/)
  if (!m) return { meta: {}, body: raw }
  const meta = {}
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':')
    if (i < 0) continue
    const key = line.slice(0, i).trim()
    let value = line.slice(i + 1).trim()
    // 去掉行尾注释（模板里有），但值本身不含 # 时才处理
    if (value.includes(' #')) value = value.slice(0, value.indexOf(' #')).trim()
    if (value.startsWith('[') && value.endsWith(']')) {
      meta[key] = value
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else {
      meta[key] = value
    }
  }
  return { meta, body: raw.slice(m[0].length) }
}


export function firstParagraph(body) {
  for (const block of body.split(/\n\n+/)) {
    const t = block.trim()
    if (!t || t.startsWith('#') || t.startsWith('>') || t.startsWith('![')) continue
    return t
      .replace(/\*\*/g, '')
      .replace(/20\d\d-\d\d-\d\d[^。]*。?/g, '')
      .trim()
  }
  return ''
}


// 步骤里的时长 -> 计时器（区间取上限，到点提醒看火候）
export function parseTimers(text) {
  const out = []
  const re = /(\d+(?:\.\d+)?)\s*(?:[–—-]\s*(\d+(?:\.\d+)?))?\s*(分钟|秒)/g
  let m
  while ((m = re.exec(text))) {
    const n = parseFloat(m[2] || m[1])
    out.push({ label: m[0].replace(/\s+/g, ''), seconds: Math.round(m[3] === '分钟' ? n * 60 : n) })
  }
  return out
}


// 食材一节 -> 分组清单（做菜模式勾选备料）
export function parseIngredients(body) {
  const m = body.match(/##\s*食材\s*\n([\s\S]*?)(?=\n##\s|$)/)
  if (!m) return []
  const groups = []
  let cur = { name: '', items: [] }
  groups.push(cur)
  for (const line of m[1].split('\n')) {
    const g = line.match(/^\*\*(.+)\*\*\s*$/)
    const item = line.match(/^[-*]\s+(.*)$/)
    if (g) { cur = { name: g[1], items: [] }; groups.push(cur) }
    else if (item) cur.items.push(item[1].trim())
  }
  return groups.filter((g) => g.items.length)
}


// 详情目录：正文二级标题 -> 锚点 id
const SECTION_IDS = {
  食材: 'sec-ingredients', 准备: 'sec-prep', 步骤: 'sec-steps',
  火候要点: 'sec-tips', 调味修正记录: 'sec-fixes', 下次改进: 'sec-next',
}
export function sectionId(text) {
  return SECTION_IDS[text.trim()] || 'sec-' + text.trim().replace(/\s+/g, '-')
}

// 份量换算：只换食材条目里的第一个数字（少许/适量没有数字，不动）
export function scaleIngredient(item, factor) {
  if (factor === 1) return item
  return item.replace(/\d+(?:\.\d+)?/, (m) => {
    const v = Math.round(parseFloat(m) * factor * 10) / 10
    return Number.isInteger(v) ? String(v) : String(v)
  })
}
