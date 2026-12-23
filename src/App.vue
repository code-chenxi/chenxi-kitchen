<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import RecipeCard from './components/RecipeCard.vue'
import TipsPage from './components/TipsPage.vue'
import TastePage from './components/TastePage.vue'
import { recipes, allTags, renderSegments, searchText, tocOf, scaleIngredient, baseServings } from './recipes.js'

// ---------- 路由（hash） ----------
const route = ref(location.hash || '#/')
function onHash() {
  route.value = location.hash || '#/'
  window.scrollTo({ top: 0 })
}
onMounted(() => window.addEventListener('hashchange', onHash))
onUnmounted(() => window.removeEventListener('hashchange', onHash))

const page = computed(() => {
  const h = route.value.replace(/^#/, '')
  if (h.startsWith('/recipe/')) return { name: 'detail', slug: decodeURIComponent(h.slice(8)) }
  if (h === '/taste') return { name: 'taste' }
  if (h === '/menu') return { name: 'menu' }
  if (h === '/tips') return { name: 'tips' }
  if (h === '/reference') return { name: 'reference' }
  if (h.startsWith('/reference/')) return { name: 'ref-detail', slug: decodeURIComponent(h.slice(11)) }
  return { name: 'home' }
})
const current = computed(() => recipes.find((r) => r.slug === page.value.slug && !r.placeholder))
watch([page, current], () => {
  const titles = { reference: '参考菜谱库 · 晨曦的厨房', 'ref-detail': '参考菜谱 · 晨曦的厨房', home: '晨曦的厨房 · chenxi-kitchen', taste: '口味档案 · 晨曦的厨房', menu: '本周菜单 · 晨曦的厨房', tips: '厨房技巧 · 晨曦的厨房' }
  document.title = page.value.name === 'detail'
    ? `${current.value?.title || '菜谱'} · 晨曦的厨房`
    : titles[page.value.name]
}, { immediate: true })

// ---------- 主题 ----------
const theme = ref(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme.value
  try { localStorage.setItem('chenxi-kitchen-theme', theme.value) } catch {}
}

// ---------- 首页筛选 ----------
const query = ref('')
const preset = ref('全部')
const activeTag = ref('')
const presets = ['全部', '已实测', '待尝试', '快手', '下饭', '清淡好洗', '收藏']

const testedCount = computed(() => recipes.filter((r) => r.status === '已实测').length)
const toTryCount = computed(() => recipes.filter((r) => r.status === '待尝试').length)

function matchPreset(r, p = preset.value) {
  switch (p) {
    case '已实测': return r.status === '已实测'
    case '待尝试': return r.status === '待尝试'
    case '快手': return r.minutes != null && r.minutes <= 30
    case '下饭': return r.tags.includes('下饭菜')
    case '清淡好洗': return r.cleanup === '好洗'
    case '收藏': return favorites.value.includes(r.slug)
    default: return true
  }
}
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return recipes.filter(
    (r) =>
      matchPreset(r) &&
      (!activeTag.value || r.tags.includes(activeTag.value)) &&
      (!q || searchText(r).includes(q)),
  )
})
function resetFilters() {
  query.value = ''
  preset.value = '全部'
  activeTag.value = ''
}

// 排序
const sortBy = ref('default')
const sortOpen = ref(false)
const sortLabel = computed(() => sortOptions.find((o) => o.value === sortBy.value)?.label)
function pickSort(v) { sortBy.value = v; sortOpen.value = false }
onMounted(() => document.addEventListener('click', (e) => {
  if (!e.target.closest('.sort-wrap')) sortOpen.value = false
}))
const sortOptions = [
  { value: 'default', label: '默认排序' },
  { value: 'recent', label: '最近做过' },
  { value: 'quick', label: '耗时最短' },
  { value: 'often', label: '做过最多' },
  { value: 'rating', label: '评分最高' },
]
const sorted = computed(() => {
  const list = [...filtered.value]
  const by = {
    recent: (a, b) => (b.lastCooked || '').localeCompare(a.lastCooked || ''),
    quick: (a, b) => (a.minutes ?? 999) - (b.minutes ?? 999),
    often: (a, b) => b.timesCooked - a.timesCooked,
    rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
  }[sortBy.value]
  return by ? list.sort(by) : list
})

// 筛选计数
const presetCount = (p) => recipes.filter((r) => matchPreset(r, p)).length
const tagCount = (t) => recipes.filter((r) => r.tags.includes(t)).length

// 收藏
const favorites = ref([])
try { favorites.value = JSON.parse(localStorage.getItem('chenxi-kitchen-favorites') || '[]') } catch {}
function toggleFav(r, e) {
  e?.stopPropagation()
  favorites.value = favorites.value.includes(r.slug)
    ? favorites.value.filter((x) => x !== r.slug)
    : [...favorites.value, r.slug]
  try { localStorage.setItem('chenxi-kitchen-favorites', JSON.stringify(favorites.value)) } catch {}
}
const isFav = (r) => favorites.value.includes(r.slug)

// 搜索高亮（转义后包 mark）
function highlight(text) {
  const esc = text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const q = query.value.trim()
  if (!q) return esc
  const qe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return esc.replace(new RegExp(qe, 'gi'), (m) => `<mark>${m}</mark>`)
}

// 今天吃什么：已实测优先，避开忌口
const draw = ref(null)
const drawing = ref(false)
function drawDish() {
  const banned = ['冬瓜', '绿叶菜']
  const ok = recipes.filter(
    (r) => !r.placeholder && !banned.some((b) => r.title.includes(b) || r.tags.includes(b)),
  )
  const pool = ok.filter((r) => r.status === '已实测')
  const from = pool.length ? pool : ok
  if (!from.length) { showToast('还没有可抽的菜，先入仓一道已实测的'); return }
  drawing.value = true
  draw.value = null
  let ticks = 0
  const iv = setInterval(() => {
    draw.value = from[Math.floor(Math.random() * from.length)]
    if (++ticks > 9) { clearInterval(iv); drawing.value = false }
  }, 90)
}

// 占位卡提示
const toast = ref('')
let toastTimer
function showToast(msg) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 2600)
}
function openRecipe(r) {
  if (r.placeholder) {
    showToast(`「${r.title}」还没写配方，做完回来补`)
    return
  }
  location.hash = `#/recipe/${r.slug}`
}

// ---------- 详情 / 做菜模式 ----------
const timer = ref(null) // { key, label, remain }
let timerInt = null
const cooking = ref(false)
const checked = ref([])
const ingChecked = ref({})
watch(current, (r) => {
  cooking.value = false
  checked.value = []
  ingChecked.value = {}
  stopTimer()
  if (!r) return
  try {
    checked.value = JSON.parse(localStorage.getItem(`chenxi-kitchen-cooking-${r.slug}`) || '[]')
    ingChecked.value = JSON.parse(localStorage.getItem(`chenxi-kitchen-ingredients-${r.slug}`) || '{}')
  } catch { checked.value = []; ingChecked.value = {} }
}, { immediate: true })

const segments = computed(() =>
  current.value
    ? renderSegments(current.value, cooking.value ? ['食材', '步骤'] : [])
    : [],
)
const doneCount = computed(() => checked.value.filter(Boolean).length)
const currentStep = computed(() => {
  const i = current.value?.steps.findIndex((_, idx) => !checked.value[idx])
  return i === -1 ? -1 : i
})
const ingTotal = computed(() =>
  current.value ? current.value.ingredients.reduce((n, g) => n + g.items.length, 0) : 0,
)
const ingDone = computed(() => Object.values(ingChecked.value).filter(Boolean).length)

function save(key, value) {
  try { localStorage.setItem(`chenxi-kitchen-${key}-${current.value.slug}`, JSON.stringify(value)) } catch {}
}
function toggleStep(i) {
  checked.value[i] = !checked.value[i]
  save('cooking', checked.value)
  if (checked.value[i] && currentStep.value >= 0) {
    setTimeout(() => {
      document.querySelectorAll('.step')[currentStep.value]
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
  }
}
function toggleIngredient(key) {
  ingChecked.value[key] = !ingChecked.value[key]
  save('ingredients', ingChecked.value)
}
function resetSteps() {
  checked.value = []
  ingChecked.value = {}
  try {
    localStorage.removeItem(`chenxi-kitchen-cooking-${current.value.slug}`)
    localStorage.removeItem(`chenxi-kitchen-ingredients-${current.value.slug}`)
  } catch {}
}

// 屏幕常亮：做菜模式自动申请，不支持静默降级
const wakeState = ref('') // '' | 'on' | 'unsupported'
let wakeLock = null
async function requestWake() {
  if (!('wakeLock' in navigator)) { wakeState.value = 'unsupported'; return }
  try {
    wakeLock = await navigator.wakeLock.request('screen')
    wakeState.value = 'on'
    wakeLock.addEventListener('release', () => { if (cooking.value) wakeState.value = '' })
  } catch { wakeState.value = 'unsupported' }
}
async function releaseWake() {
  try { await wakeLock?.release() } catch {}
  wakeLock = null
  wakeState.value = ''
}
watch(cooking, (on) => (on ? requestWake() : releaseWake()))
function onVisibility() {
  if (cooking.value && document.visibilityState === 'visible' && wakeState.value !== 'on') requestWake()
}
onMounted(() => document.addEventListener('visibilitychange', onVisibility))
onUnmounted(() => { document.removeEventListener('visibilitychange', onVisibility); releaseWake(); stopTimer() })

// 步骤计时器
function fmtTime(sec) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m ? `${m}:${String(s).padStart(2, '0')}` : `${s} 秒`
}
function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    ;[0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.18, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.32)
    })
  } catch {}
  try { navigator.vibrate?.([200, 100, 200]) } catch {}
}
function startTimer(key, t) {
  stopTimer()
  const endsAt = Date.now() + t.seconds * 1000
  timer.value = { key, label: t.label, remain: t.seconds }
  timerInt = setInterval(() => {
    const remain = Math.round((endsAt - Date.now()) / 1000)
    if (remain <= 0) {
      stopTimer()
      beep()
      showToast(`⏰ ${t.label}到点，看火候！`)
    } else {
      timer.value = { key, label: t.label, remain }
    }
  }, 250)
}
function stopTimer() {
  clearInterval(timerInt)
  timerInt = null
  timer.value = null
}

// ---------- 最近看过 / 相关菜谱 / 本地做菜记录 ----------
const recentSlugs = ref([])
try { recentSlugs.value = JSON.parse(localStorage.getItem('chenxi-kitchen-recent') || '[]') } catch {}
watch(current, (r) => {
  if (!r) return
  recentSlugs.value = [r.slug, ...recentSlugs.value.filter((x) => x !== r.slug)].slice(0, 4)
  try { localStorage.setItem('chenxi-kitchen-recent', JSON.stringify(recentSlugs.value)) } catch {}
})
const recentRecipes = computed(() =>
  recentSlugs.value.map((slug) => recipes.find((r) => r.slug === slug)).filter(Boolean),
)
const related = computed(() => {
  if (!current.value) return []
  return recipes
    .filter((r) => r.slug !== current.value.slug)
    .map((r) => ({ r, shared: r.tags.filter((t) => current.value.tags.includes(t)).length }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared)
    .map((x) => x.r)
})
const cookLog = ref([])
try { cookLog.value = JSON.parse(localStorage.getItem('chenxi-kitchen-cook-log') || '[]') } catch {}
const loggedToday = computed(() =>
  current.value && cookLog.value.some(
    (e) => e.slug === current.value.slug && e.date === new Date().toISOString().slice(0, 10),
  ),
)
function logCooked() {
  cookLog.value = [
    { slug: current.value.slug, title: current.value.title, date: new Date().toISOString().slice(0, 10) },
    ...cookLog.value,
  ]
  try { localStorage.setItem('chenxi-kitchen-cook-log', JSON.stringify(cookLog.value)) } catch {}
  showToast('已记在本机，记得回仓库更新实测')
}
function recordIssueUrl(r) {
  const title = encodeURIComponent(`[实测记录] ${r.title}`)
  const body = encodeURIComponent(
    `${new Date().toISOString().slice(0, 10)} 做了一次「${r.title}」。\n\n- 味道：\n- 调整：\n- 评分（/5）：\n\n做完更新 recipes/${r.slug}.md 的 status/times_cooked/rating/last_cooked。`,
  )
  return `https://github.com/code-chenxi/chenxi-kitchen/issues/new?title=${title}&body=${body}`
}
const refRelated = computed(() => {
  if (!refDetail.value || !refIndex.value) return []
  return refIndex.value.recipes
    .filter((r) => r.category === refDetail.value.category && r.slug !== refDetail.value.slug)
    .slice(0, 3)
})

// ---------- 本周菜单 ----------
const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const menu = ref([])
try { menu.value = JSON.parse(localStorage.getItem('chenxi-kitchen-menu') || '[]') } catch {}
function saveMenu() { try { localStorage.setItem('chenxi-kitchen-menu', JSON.stringify(menu.value)) } catch {} }
function addToMenu(kind, slug, title) {
  const day = (new Date().getDay() + 6) % 7
  if (menu.value.some((e) => e.kind === kind && e.slug === slug && e.day === day)) {
    showToast(`「${title}」今天已经在菜单里了`)
    return
  }
  menu.value = [...menu.value, { day, kind, slug, title }]
  saveMenu()
  showToast(`已加入${DAYS[day]}菜单`)
}
function removeFromMenu(i) { menu.value = menu.value.filter((_, x) => x !== i); saveMenu() }
function moveMenu(i, delta) {
  const e = menu.value[i]
  e.day = (e.day + delta + 7) % 7
  menu.value = [...menu.value]
  saveMenu()
}
const menuByDay = computed(() => DAYS.map((d, i) => ({
  day: d,
  entries: menu.value.map((e, idx) => ({ ...e, idx })).filter((e) => e.day === i),
})))
async function copyMenuShopping() {
  const lines = ['本周菜单购物清单', '']
  for (const e of menu.value) {
    lines.push(`【${DAYS[e.day]}】${e.title}${e.kind === 'ref' ? '（参考菜，用量见详情）' : ''}`)
    if (e.kind === 'mine') {
      const r = recipes.find((x) => x.slug === e.slug)
      if (r) for (const g of r.ingredients) for (const item of g.items) lines.push(`- ${item}`)
    }
    lines.push('')
  }
  try { await navigator.clipboard.writeText(lines.join('\n')); showToast('购物清单已复制') }
  catch { showToast('复制失败，浏览器不允许') }
}

// ---------- 参考菜谱库（HowToCook，懒加载，与我的菜谱隔离） ----------
const refIndex = ref(null)
const refLoading = ref(false)
const refError = ref('')
const refQuery = ref('')
const refCategory = ref('全部')
const refAvoid = ref(false)
const refPage = ref(1)
const refSort = ref('default')
const REF_SORTS = [['default', '默认'], ['easy', '难度低优先'], ['cal', '卡路里低优先']]
function drawReference() {
  const pool = refFiltered.value
  if (!pool.length) { showToast('当前条件下没有可抽的参考菜'); return }
  openRef(pool[Math.floor(Math.random() * pool.length)])
}
const REF_PAGE_SIZE = 24
const BANNED = ['冬瓜', '菠菜', '青菜', '油麦菜', '生菜', '空心菜', '韭菜', '芹菜', '茼蒿', '苋菜', '芥蓝', '菜心', '娃娃菜', '小白菜', '大白菜', '上海青', '绿叶菜']
const refCategories = computed(() => {
  if (!refIndex.value) return []
  const counts = {}
  for (const r of refIndex.value.recipes) counts[r.categoryLabel] = (counts[r.categoryLabel] || 0) + 1
  return [['全部', refIndex.value.recipes.length], ...Object.entries(counts)]
})
const refFiltered = computed(() => {
  if (!refIndex.value) return []
  const q = refQuery.value.trim().toLowerCase()
  const list = refIndex.value.recipes.filter((r) =>
    (refCategory.value === '全部' || r.categoryLabel === refCategory.value) &&
    (!q || r.search.includes(q)) &&
    (!refAvoid.value || !BANNED.some((b) => r.search.includes(b))),
  )
  const diffRank = { '简单': 0, '中等': 1, '费功夫': 2 }
  if (refSort.value === 'easy') list.sort((a, b) => (diffRank[a.difficulty] ?? 3) - (diffRank[b.difficulty] ?? 3))
  if (refSort.value === 'cal') list.sort((a, b) => (parseFloat(a.calories) || 1e9) - (parseFloat(b.calories) || 1e9))
  return list
})
const refPageCount = computed(() => Math.max(1, Math.ceil(refFiltered.value.length / REF_PAGE_SIZE)))
const refPaged = computed(() =>
  refFiltered.value.slice((refPage.value - 1) * REF_PAGE_SIZE, refPage.value * REF_PAGE_SIZE),
)
watch([refQuery, refCategory, refAvoid, refSort], () => (refPage.value = 1))
async function loadRefIndex() {
  if (refIndex.value || refLoading.value) return
  refLoading.value = true
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}reference/index.json`)
    if (!res.ok) throw new Error(res.status)
    refIndex.value = await res.json()
  } catch { refError.value = '参考菜谱库加载失败，检查网络后刷新' }
  refLoading.value = false
}
const refCooking = ref(false)
const refChecked = ref([])
function toggleRefStep(i) {
  refChecked.value[i] = !refChecked.value[i]
  try { localStorage.setItem(`chenxi-kitchen-ref-cooking-${refDetail.value.slug}`, JSON.stringify(refChecked.value)) } catch {}
}
const refDetail = ref(null)
const refDetailLoading = ref(false)
async function loadRefDetail(slug) {
  refDetail.value = null
  refDetailLoading.value = true
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}reference/details/${slug}.json`)
    if (!res.ok) throw new Error(res.status)
    refDetail.value = await res.json()
    refCooking.value = false
    try { refChecked.value = JSON.parse(localStorage.getItem(`chenxi-kitchen-ref-cooking-${slug}`) || '[]') } catch { refChecked.value = [] }
    document.title = `${refDetail.value.title}（参考） · 晨曦的厨房`
  } catch { refError.value = '这道参考菜加载失败' }
  refDetailLoading.value = false
}
watch(page, (p) => {
  if (p.name === 'reference') loadRefIndex()
  if (p.name === 'ref-detail') { loadRefIndex(); loadRefDetail(p.slug) }
}, { immediate: true })
function openRef(r) { location.hash = `#/reference/${r.slug}` }
function coverError(e, r) {
  const img = e.target
  if (!img.dataset.fb && r.coverFallback) { img.dataset.fb = '1'; img.src = r.coverFallback }
  else img.replaceWith(Object.assign(document.createElement('div'), {
    className: 'cover-fallback', innerHTML: `<span class="ph-icon">🍽</span><strong>${r.title}</strong><small>参考 · 图片暂时加载不出来</small>`,
  }))
}
function issueUrl(r) {
  const title = encodeURIComponent(`[待尝试] ${r.title}`)
  const body = encodeURIComponent(
    `想做这道参考菜：${r.title}\n\n来源：HowToCook ${r.sourceUrl || ''}\n\n做完后按模板建档 recipes/，更新状态、次数和评分。`,
  )
  return `https://github.com/code-chenxi/chenxi-kitchen/issues/new?title=${title}&body=${body}&labels=to-try`
}

// ---------- 灯箱 ----------
const lightbox = ref(null)
let lightboxReturnFocus = null
watch(lightbox, (v) => {
  if (v) {
    lightboxReturnFocus = document.activeElement
    setTimeout(() => document.querySelector('.lightbox-close')?.focus(), 30)
  } else if (lightboxReturnFocus?.focus) {
    lightboxReturnFocus.focus()
    lightboxReturnFocus = null
  }
})
const stars = (rating) => rating ? '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating)) : ''
function onArticleClick(e) {
  if (e.target.tagName === 'IMG') lightbox.value = { src: e.target.src, alt: e.target.alt }
}
function onKey(e) {
  if (e.key === 'Escape') {
    lightbox.value = null; sortOpen.value = false
    if (document.activeElement?.classList?.contains('search-input')) {
      query.value = ''; refQuery.value = ''
    }
  }
  if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
    const input = document.querySelector('.search-input')
    if (input) { e.preventDefault(); input.focus() }
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))

const toc = computed(() => (current.value ? tocOf(current.value) : []))
function jumpTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const progress = ref(0)
const showTop = ref(false)
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight
  progress.value = max > 0 ? Math.min(1, scrollY / max) : 0
  showTop.value = scrollY > 700
}
onMounted(() => { addEventListener('scroll', onScroll, { passive: true }); onScroll() })
onUnmounted(() => removeEventListener('scroll', onScroll))

const servingsChoice = ref(null) // null = 配方基准人数
watch(current, () => (servingsChoice.value = null))
const servingsNow = computed(() => servingsChoice.value ?? (current.value ? baseServings(current.value) : 2))
const scaleFactor = computed(() =>
  current.value ? servingsNow.value / baseServings(current.value) : 1,
)
const scaledItem = (item) => scaleIngredient(item, scaleFactor.value)

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text)
    showToast(okMsg)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    try { document.execCommand('copy'); showToast(okMsg) }
    catch { showToast('复制失败，长按手动复制吧') }
    ta.remove()
  }
}
function copyShoppingList() {
  const r = current.value
  const lines = [`🛒 ${r.title}（${servingsNow.value} 人份）`]
  for (const g of r.ingredients) {
    if (g.name) lines.push(`【${g.name}】`)
    for (const item of g.items) lines.push(`- ${scaledItem(item)}`)
  }
  copyText(lines.join('\n'), '购物清单已复制')
}
function copyShareLink() {
  copyText(location.href, '链接已复制，发给谁都行')
}
// 装到桌面（浏览器给出安装机会时才出现按钮）
const installPrompt = ref(null)
onMounted(() => {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt.value = e
  })
})
async function installApp() {
  if (!installPrompt.value) return
  installPrompt.value.prompt()
  await installPrompt.value.userChoice.catch(() => {})
  installPrompt.value = null
}
function printPage() { window.print() }
const cleanupClass = (c) => ({ 好洗: 'good', 一般: 'ok', 费劲: 'hard' })[c] || 'ok'
</script>

<template>
  <div v-if="page.name === 'detail'" class="read-progress" :style="{ width: progress * 100 + '%' }"></div>
  <a class="skip-link" href="#main" @click.prevent="document.getElementById('main')?.focus()">跳到内容</a>
  <header class="topbar">
    <a class="brand" href="#/">
      <span class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M4 12h16a8 8 0 0 1-16 0Z" fill="currentColor" stroke="none" opacity=".9"/>
          <path d="M8.5 8.5c0-1.6 1.4-1.9 1.4-3.5M13 8.5c0-1.6 1.4-1.9 1.4-3.5"/>
        </svg>
      </span>
      <span class="brand-text">晨曦的厨房<small>chenxi-kitchen</small></span>
    </a>
    <nav class="nav" @click="$event.target.closest('a')?.blur()">
      <a href="#/" :class="{ active: page.name === 'home' || page.name === 'detail' }">菜谱库</a>
      <a href="#/reference" :class="{ active: page.name.startsWith('ref') }">参考菜谱库</a>
      <a href="#/menu" :class="{ active: page.name === 'menu' }">本周菜单</a>
      <a href="#/tips" :class="{ active: page.name === 'tips' }">厨房技巧</a>
      <a href="#/taste" :class="{ active: page.name === 'taste' }">口味档案</a>
      <a href="https://github.com/code-chenxi/chenxi-kitchen" target="_blank" rel="noreferrer">GitHub</a>
      <button v-if="installPrompt" class="install-btn" @click="installApp">装到桌面</button>
      <button class="theme-btn" :aria-label="theme === 'dark' ? '切到浅色' : '切到深色'" @click="toggleTheme">
        <svg v-if="theme === 'dark'" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M20.6 14.2A8.8 8.8 0 0 1 9.8 3.4a.6.6 0 0 0-.8-.7 10.2 10.2 0 1 0 12.3 12.3.6.6 0 0 0-.7-.8Z"/></svg>
      </button>
    </nav>
  </header>

  <main class="wrap" id="main" tabindex="-1">
    <!-- 首页 -->
    <template v-if="page.name === 'home'">
      <section class="hero">
        <div class="hero-text">
          <h1>菜谱库</h1>
          <p>只收自己在家真正做过的菜，每篇带实拍图和调味修正记录。</p>
        </div>
        <p class="hero-stats">
          已实测 <strong>{{ testedCount }}</strong> · 待尝试 <strong>{{ toTryCount }}</strong> · 共 <strong>{{ recipes.length }}</strong> 道
        </p>
      </section>

      <section class="toolbar">
        <div class="toolbar-main">
          <div class="search">
            <svg class="search-icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>
            <input v-model="query" type="search" class="search-input" placeholder="搜菜名、标签、食材…" aria-label="搜索菜谱" />
            <kbd v-if="!query" class="search-kbd" title="按 / 快速搜索">/</kbd><button v-if="query" class="clear" aria-label="清空搜索" @click="query = ''">✕</button>
          </div>
          <button class="btn draw-btn" @click="drawDish">🎲 今天吃什么</button>
          <div class="sort-wrap">
            <button class="sort-btn" aria-haspopup="listbox" :aria-expanded="sortOpen" @click="sortOpen = !sortOpen">
              {{ sortLabel }} <svg class="sort-caret" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <ul v-if="sortOpen" class="sort-menu" role="listbox" aria-label="排序方式">
              <li v-for="o in sortOptions" :key="o.value">
                <button
                  role="option" :aria-selected="sortBy === o.value"
                  :class="{ selected: sortBy === o.value }" @click="pickSort(o.value)"
                ><span class="sort-check">{{ sortBy === o.value ? '✓' : '' }}</span>{{ o.label }}</button>
              </li>
            </ul>
          </div>
        </div>
        <div class="chips scroll-x" role="group" aria-label="筛选">
          <button
            v-for="p in presets" :key="p"
            class="chip" :class="{ active: preset === p && !activeTag, zero: presetCount(p) === 0 }" :aria-pressed="preset === p && !activeTag"
            @click="preset = p; activeTag = ''"
          >{{ p }}<span class="chip-count">{{ presetCount(p) }}</span></button>
        </div>
        <div class="chips tags scroll-x" role="group" aria-label="标签筛选">
          <button
            v-for="t in allTags" :key="t"
            class="chip small" :class="{ active: activeTag === t }" :aria-pressed="activeTag === t"
            @click="activeTag = activeTag === t ? '' : t; preset = '全部'"
          ># {{ t }} · {{ tagCount(t) }}</button>
        </div>
        <div v-if="draw" class="draw-card" :class="{ drawing }">
          <img v-if="draw.cover" :src="draw.cover" :alt="draw.title" />
          <div v-else class="draw-fallback">{{ draw.title }}</div>
          <div class="draw-info">
            <span>{{ drawing ? '抽签中…' : '今天就吃它' }}</span>
            <strong>{{ draw.title }}</strong>
            <span>{{ draw.time }} · {{ draw.status }} · 洗碗{{ draw.cleanup || '未知' }}</span>
          </div>
          <div v-if="!drawing" class="draw-actions">
            <button class="btn primary" @click="openRecipe(draw)">就它了</button>
            <button class="btn" @click="drawDish">再抽一次</button>
            <button class="btn ghost" @click="draw = null">收起</button>
          </div>
        </div>
      </section>

      <p v-if="recentRecipes.length && !query" class="recent-row">
        最近看过：
        <a v-for="r in recentRecipes" :key="r.slug" :href="`#/recipe/${r.slug}`">{{ r.title }}</a>
      </p>
      <p class="result-count">
        显示 {{ sorted.length }} 道<template v-if="preset !== '全部' || activeTag || query">
          · <button class="link-btn" @click="resetFilters">清掉筛选</button></template>
      </p>
      <section v-if="sorted.length" class="grid">
        <RecipeCard
          v-for="(r, i) in sorted" :key="r.slug" :recipe="r" :index="i"
          :fav="isFav(r)" :query="query"
          @open="openRecipe" @toggle-fav="toggleFav"
        />
      </section>

      <section v-else class="empty">
        <div class="empty-icon">🍽️</div>
        <p v-if="preset === '清淡好洗' && !query && !activeTag">
          还没有清淡好洗的菜入仓，等第一道。
        </p>
        <p v-else-if="preset === '收藏' && !query && !activeTag">
          还没收藏。点卡片右上角的 ☆，常做的菜放这里。
        </p>
        <p v-else>没找到符合的菜，换个关键词或清掉筛选试试。</p>
        <button class="btn" @click="resetFilters">看全部菜谱</button>
      </section>
    </template>

    <!-- 详情 -->
    <template v-else-if="page.name === 'detail' && current">
      <div class="detail"><a class="back" href="#/">← 菜谱库</a></div>
      <article class="detail">
        <div v-if="current.cover" class="detail-cover" @click="lightbox = { src: current.cover, alt: current.title }">
          <img :src="current.cover" :alt="current.title" fetchpriority="high" decoding="async" />
          <span class="badge" :class="current.status === '已实测' ? 'tested' : 'totry'">{{ current.status }}</span>
        </div>
        <div class="detail-title-row">
          <h1>{{ current.title }}</h1>
          <button class="fav-btn detail" :class="{ on: isFav(current) }"
            :aria-label="isFav(current) ? '取消收藏' : '收藏这道菜'"
            @click="toggleFav(current, $event)">{{ isFav(current) ? '★ 已收藏' : '☆ 收藏' }}</button>
        </div>
        <div class="tag-row">
          <span v-for="t in current.tags" :key="t" class="tag">{{ t }}</span>
        </div>
        <div class="info-bar">
          <div v-if="current.time"><span>耗时</span><strong>{{ current.time }}</strong></div>
          <div v-if="current.servings"><span>份量</span><strong>{{ current.servings }}</strong></div>
          <div v-if="current.difficulty"><span>难度</span><strong>{{ current.difficulty }}</strong></div>
          <div v-if="current.cleanup"><span>洗碗</span><strong>{{ current.cleanup }}</strong></div>
          <div><span>状态</span><strong>{{ current.status }}</strong></div>
          <div v-if="current.timesCooked"><span>做过</span><strong>{{ current.timesCooked }} 次</strong></div>
          <div v-if="current.rating"><span>评分</span><strong class="stars">{{ stars(current.rating) }} {{ current.rating }}</strong></div>
          <div v-if="current.lastCooked"><span>最近一次</span><strong>{{ current.lastCooked }}</strong></div>
        </div>

        <div class="cooking-bar">
          <button class="btn" :class="{ primary: cooking }" @click="cooking = !cooking">
            {{ cooking ? '退出做菜模式' : '👩‍🍳 做菜模式' }}
          </button>
          <template v-if="cooking">
            <div class="progress">
              <div class="progress-fill" :style="{ width: current.steps.length ? (doneCount / current.steps.length) * 100 + '%' : '0%' }"></div>
            </div>
            <span class="progress-text">{{ doneCount }} / {{ current.steps.length }}</span>
            <span v-if="wakeState === 'on'" class="wake">🔆 屏幕常亮中</span>
            <span v-else-if="wakeState === 'unsupported'" class="wake dim">此浏览器不支持常亮</span>
            <button class="btn ghost" @click="resetSteps">重置</button>
          </template>
          <span class="bar-actions">
            <button class="btn ghost" @click="addToMenu('mine', current.slug, current.title)">＋ 本周菜单</button>
            <button class="btn ghost" @click="copyShoppingList">🛒 购物清单</button>
            <button class="btn ghost" @click="copyShareLink">🔗 分享</button>
            <button class="btn ghost" @click="printPage">🖨 打印</button>
          </span>
        </div>

        <nav v-if="toc.length > 2" class="toc" aria-label="本页目录">
          <button v-for="t in toc" :key="t.id" @click="jumpTo(t.id)">{{ t.text }}</button>
        </nav>

        <div class="article" :class="{ cooking }" @click="onArticleClick">
          <template v-for="(seg, si) in segments" :key="si">
            <div v-if="seg.type === 'html'" v-html="seg.html"></div>

            <template v-else-if="seg.name === '食材'">
              <h2 id="sec-ingredients">食材 <span class="ing-progress">备齐 {{ ingDone }} / {{ ingTotal }}</span></h2>
              <div class="servings-row">
                <span>做几人份</span>
                <div class="chips">
                  <button
                    v-for="n in [1, 2, 3, 4]" :key="n"
                    class="chip small" :class="{ active: servingsNow === n }" :aria-pressed="servingsNow === n"
                    @click="servingsChoice = n"
                  >{{ n }} 人</button>
                </div>
                <span v-if="scaleFactor !== 1" class="servings-note">用量已按 ×{{ scaleFactor }} 换算</span>
              </div>
              <div v-for="g in current.ingredients" :key="g.name" class="ing-group">
                <h3 v-if="g.name">{{ g.name }}</h3>
                <label
                  v-for="item in g.items" :key="item"
                  class="ing-item" :class="{ done: ingChecked[g.name + item] }"
                >
                  <input
                    type="checkbox" :checked="!!ingChecked[g.name + item]"
                    @change="toggleIngredient(g.name + item)"
                  />
                  <span>{{ scaledItem(item) }}</span>
                </label>
              </div>
              <p v-if="ingTotal && ingDone === ingTotal" class="all-done small">🧺 食材备齐，开火！</p>
            </template>

            <template v-else-if="seg.name === '步骤'">
              <h2 id="sec-steps">步骤</h2>
              <ol class="step-list">
                <li
                  v-for="(st, i) in current.steps" :key="i"
                  class="step" :class="{ done: checked[i], current: i === currentStep }"
                >
                  <label>
                    <input type="checkbox" :checked="!!checked[i]" @change="toggleStep(i)" />
                    <span class="step-num">{{ i + 1 }}</span>
                    <span class="step-text" v-html="st.html"></span>
                  </label>
                  <div v-if="st.timers.length" class="timer-row">
                    <template v-for="(t, ti) in st.timers" :key="ti">
                      <button
                        v-if="timer && timer.key === i + '-' + ti"
                        class="timer-btn running" @click="stopTimer"
                      >⏳ {{ fmtTime(timer.remain) }} · 点我取消</button>
                      <button v-else class="timer-btn" @click="startTimer(i + '-' + ti, t)">
                        ⏱ 计时 {{ t.label }}<span v-if="t.label.includes('–')" class="timer-note">取上限</span>
                      </button>
                    </template>
                  </div>
                  <div v-if="st.images.length" class="step-images">
                    <img
                      v-for="img in st.images" :key="img.src"
                      :src="img.src" :alt="img.alt" loading="lazy" decoding="async"
                      @click="lightbox = img"
                    />
                  </div>
                </li>
              </ol>
              <div v-if="doneCount === current.steps.length && current.steps.length" class="all-done-card">
                <p>🎉 全部做完，开饭！</p>
                <div class="all-done-actions">
                  <button v-if="!loggedToday" class="btn primary" @click="logCooked">记一次（只存本机）</button>
                  <span v-else class="dim">今天已记在本机 ✓</span>
                  <a class="btn ghost" :href="recordIssueUrl(current)" target="_blank" rel="noreferrer">回仓库更新实测 ↗</a>
                </div>
              </div>
            </template>
          </template>
        </div>

        <section v-if="related.length" class="related">
          <h2>相关菜谱</h2>
          <div class="related-row">
            <a v-for="r in related" :key="r.slug" class="related-card" :href="`#/recipe/${r.slug}`">
              <strong>{{ r.title }}</strong>
              <span>{{ r.status }} · {{ r.time }} · 洗碗{{ r.cleanup }}</span>
            </a>
          </div>
        </section>
      </article>
    </template>

    <!-- 详情不存在 -->
    <section v-else-if="page.name === 'detail'" class="empty">
      <div class="empty-icon">🤔</div>
      <p>这道菜还没入仓，或者链接写错了。</p>
      <a class="btn" href="#/">回菜谱库</a>
    </section>


    <!-- 参考菜谱库 -->
    <template v-else-if="page.name === 'reference'">
      <section class="hero">
        <div class="hero-text">
          <h1>参考菜谱库</h1>
          <p>来自 HowToCook 程序员做饭指南（Unlicense），已转成我们仓库的风格。没实测过，想做哪道就加入待尝试。</p>
        </div>
        <p v-if="refIndex" class="hero-stats">共 <strong>{{ refIndex.count }}</strong> 道 · 同步于 {{ refIndex.syncedAt }}</p>
      </section>

      <section class="toolbar">
        <div class="toolbar-main">
          <div class="search">
            <svg class="search-icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>
            <input v-model="refQuery" type="search" class="search-input" placeholder="搜菜名、食材…" aria-label="搜索参考菜谱" />
            <kbd v-if="!refQuery" class="search-kbd" title="按 / 快速搜索">/</kbd><button v-if="refQuery" class="clear" aria-label="清空搜索" @click="refQuery = ''">✕</button>
          </div>
          <div class="chips ref-sort" role="group" aria-label="参考排序">
            <button
              v-for="[key, label] in REF_SORTS" :key="key"
              class="chip small" :class="{ active: refSort === key }" :aria-pressed="refSort === key"
              @click="refSort = key"
            >{{ label }}</button>
          </div>
          <button class="btn" @click="drawReference">🎲 随机一道</button>
          <label class="avoid-toggle">
            <input type="checkbox" v-model="refAvoid" />
            <span>避开我的忌口</span>
          </label>
        </div>
        <div class="chips scroll-x" role="group" aria-label="分类筛选">
          <button
            v-for="[cat, n] in refCategories" :key="cat"
            class="chip" :class="{ active: refCategory === cat }" :aria-pressed="refCategory === cat"
            @click="refCategory = cat"
          >{{ cat }}<span class="chip-count">{{ n }}</span></button>
        </div>
      </section>

      <div v-if="refLoading" class="grid ref-grid" aria-label="加载参考菜谱库">
          <div v-for="i in 6" :key="i" class="skeleton-card"><div class="skeleton-cover"></div><div class="skeleton-line w60"></div><div class="skeleton-line"></div></div>
        </div>
      <p v-else-if="refError" class="ref-state">{{ refError }}</p>
      <template v-else-if="refIndex">
        <p class="result-count">显示 {{ refFiltered.length }} 道 · 第 {{ refPage }} / {{ refPageCount }} 页</p>
        <section v-if="refPaged.length" class="grid ref-grid">
          <article
            v-for="r in refPaged" :key="r.slug" class="card ref-card"
            @click="openRef(r)"
          >
            <div class="cover">
              <img v-if="r.cover" :src="r.cover" :alt="r.title" loading="lazy" decoding="async" @error="coverError($event, r)" />
              <div v-else class="cover-fallback">
                <span class="ph-icon">🍽</span>
                <strong>{{ r.title }}</strong>
                <small>参考 · 原文没配图</small>
              </div>
              <span class="badge ref-badge cover-badge">参考</span>
            </div>
            <div class="card-body">
              <div class="ref-card-top">
                <span class="ref-cat">{{ r.categoryLabel }}</span>
              </div>
              <h2><a :href="`#/reference/${r.slug}`" @click.stop>{{ r.title }}</a></h2>
              <p class="excerpt">{{ r.excerpt }}</p>
              <div class="meta-row">
                <span v-if="r.difficulty">难度 {{ r.difficulty }}</span>
                <span v-if="r.calories">{{ r.calories }} 大卡</span>
              </div>
            </div>
          </article>
        </section>
        <section v-else class="empty">
          <div class="empty-icon">🍽️</div>
          <p>没找到符合的参考菜，换个关键词或关掉忌口开关试试。</p>
        </section>
        <nav v-if="refPageCount > 1" class="pager" aria-label="分页">
          <button class="btn ghost" :disabled="refPage <= 1" @click="refPage--">← 上一页</button>
          <span>{{ refPage }} / {{ refPageCount }}</span>
          <button class="btn ghost" :disabled="refPage >= refPageCount" @click="refPage++">下一页 →</button>
        </nav>
      </template>
    </template>

    <!-- 参考菜详情 -->
    <template v-else-if="page.name === 'ref-detail'">
      <div class="detail"><a class="back" href="#/reference">← 参考菜谱库</a></div>
      <p v-if="refDetailLoading" class="ref-state">加载中…</p>
      <article v-else-if="refDetail" class="detail">
        <div class="ref-banner">
          <span class="badge ref-badge static">参考</span>
          <span>参考菜谱 · 来源
            <a class="inline-link" :href="refDetail.sourceUrl" target="_blank" rel="noreferrer">HowToCook 原文 ↗</a>
            · 未实测
          </span>
        </div>
        <h1>{{ refDetail.title }}</h1>
        <div class="info-bar">
          <div><span>分类</span><strong>{{ refDetail.categoryLabel }}</strong></div>
          <div v-if="refDetail.difficulty"><span>难度</span><strong>{{ refDetail.difficulty }}</strong></div>
          <div v-if="refDetail.calories"><span>卡路里</span><strong>{{ refDetail.calories }} 大卡</strong></div>
          <div><span>状态</span><strong>参考</strong></div>
        </div>
        <div class="cooking-bar">
          <a class="btn primary" :href="issueUrl(refDetail)" target="_blank" rel="noreferrer">＋ 加入我的待尝试</a>
          <button class="btn" @click="addToMenu('ref', refDetail.slug, refDetail.title)">＋ 本周菜单</button>
          <span class="ref-note">会跳到 GitHub 预填一个 Issue，确认后创建</span>
        </div>
        <div class="cooking-bar">
          <button class="btn" :class="{ primary: refCooking }" @click="refCooking = !refCooking">
            {{ refCooking ? '退出做菜模式' : '👩‍🍳 做菜模式' }}
          </button>
          <template v-if="refCooking && refDetail.steps?.length">
            <div class="progress">
              <div class="progress-fill" :style="{ width: (refChecked.filter(Boolean).length / refDetail.steps.length) * 100 + '%' }"></div>
            </div>
            <span class="progress-text">{{ refChecked.filter(Boolean).length }} / {{ refDetail.steps.length }}</span>
          </template>
        </div>
        <section v-if="refCooking && refDetail.steps?.length" class="article cooking">
          <h2>步骤清单</h2>
          <ol class="step-list">
            <li v-for="(st, i) in refDetail.steps" :key="i" class="step" :class="{ done: refChecked[i] }">
              <label>
                <input type="checkbox" :checked="!!refChecked[i]" @change="toggleRefStep(i)" />
                <span class="step-num">{{ i + 1 }}</span>
                <span class="step-text">{{ st }}</span>
              </label>
            </li>
          </ol>
          <p v-if="refChecked.filter(Boolean).length === refDetail.steps.length" class="all-done">🎉 全部做完，开饭！记得回仓库建档实测。</p>
        </section>
        <div class="article" @click="onArticleClick" v-html="refDetail.html"></div>
        <section v-if="refRelated.length" class="related">
          <h2>同分类参考</h2>
          <div class="related-row">
            <a v-for="r in refRelated" :key="r.slug" class="related-card" :href="`#/reference/${r.slug}`">
              <strong>{{ r.title }}</strong>
              <span>参考 · 难度{{ r.difficulty || '未知' }}<template v-if="r.calories"> · {{ r.calories }} 大卡</template></span>
            </a>
          </div>
        </section>
      </article>
      <section v-else class="empty">
        <div class="empty-icon">🤔</div>
        <p>{{ refError || '这道参考菜不存在。' }}</p>
        <a class="btn" href="#/reference">回参考菜谱库</a>
      </section>
    </template>

    <TipsPage v-else-if="page.name === 'tips'" />

    <template v-else-if="page.name === 'menu'">
      <section class="hero">
        <div class="hero-text">
          <h1>本周菜单</h1>
          <p>在菜谱详情点「＋ 本周菜单」排进来，只存本机。排好了一键汇总购物清单。</p>
        </div>
        <p class="hero-stats">已排 <strong>{{ menu.length }}</strong> 道</p>
      </section>
      <div v-if="menu.length" class="cooking-bar">
        <button class="btn primary" @click="copyMenuShopping">🛒 汇总购物清单</button>
        <button class="btn ghost" @click="menu = []; saveMenu()">清空本周</button>
      </div>
      <section v-if="menu.length" class="menu-grid">
        <div v-for="g in menuByDay" :key="g.day" class="menu-day" :class="{ empty: !g.entries.length }">
          <h2>{{ g.day }}</h2>
          <div v-for="e in g.entries" :key="e.idx" class="menu-entry">
            <a :href="e.kind === 'mine' ? `#/recipe/${e.slug}` : `#/reference/${e.slug}`">{{ e.title }}</a>
            <span class="badge ref-badge static">{{ e.kind === 'mine' ? '我的' : '参考' }}</span>
            <span class="menu-actions">
              <button aria-label="挪到前一天" @click="moveMenu(e.idx, -1)">◀</button>
              <button aria-label="挪到后一天" @click="moveMenu(e.idx, 1)">▶</button>
              <button aria-label="移除" @click="removeFromMenu(e.idx)">✕</button>
            </span>
          </div>
          <p v-if="!g.entries.length" class="dim">还没排</p>
        </div>
      </section>
      <section v-else class="empty">
        <div class="empty-icon">🗓️</div>
        <p>本周还没排菜。去菜谱库或参考库挑几道加入吧。</p>
        <a class="btn" href="#/">去菜谱库</a>
      </section>
    </template>

    <TastePage v-else :cook-log="cookLog" />
  </main>

  <footer class="footer">
    <span>chenxi-kitchen · 只收自己做过的菜</span>
    <a href="https://github.com/code-chenxi/chenxi-kitchen" target="_blank" rel="noreferrer">仓库</a>
  </footer>

  <button v-if="showTop" class="to-top" aria-label="回顶部" @click="scrollTo({ top: 0, behavior: 'smooth' })">↑</button>
  <div v-if="toast" class="toast" role="status">{{ toast }}</div>

  <div v-if="lightbox" class="lightbox" role="dialog" aria-modal="true" :aria-label="lightbox.alt || '大图'" @click="lightbox = null">
    <img :src="lightbox.src" :alt="lightbox.alt" />
    <p v-if="lightbox.alt">{{ lightbox.alt }}</p>
    <button class="lightbox-close" aria-label="关闭大图">✕</button>
  </div>
</template>
