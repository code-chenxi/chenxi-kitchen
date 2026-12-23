<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { recipes, allTags, renderBody, searchText } from './recipes.js'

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
  return { name: 'home' }
})
const current = computed(() => recipes.find((r) => r.slug === page.value.slug && !r.placeholder))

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
const presets = ['全部', '已实测', '待尝试', '快手', '下饭', '清淡好洗']

const testedCount = computed(() => recipes.filter((r) => r.status === '已实测').length)
const toTryCount = computed(() => recipes.filter((r) => r.status === '待尝试').length)

function matchPreset(r) {
  switch (preset.value) {
    case '已实测': return r.status === '已实测'
    case '待尝试': return r.status === '待尝试'
    case '快手': return r.minutes != null && r.minutes <= 30
    case '下饭': return r.tags.includes('下饭菜')
    case '清淡好洗': return r.cleanup === '好洗'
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
const cooking = ref(false)
const checked = ref([])
watch(current, (r) => {
  cooking.value = false
  checked.value = []
  if (!r) return
  try {
    checked.value = JSON.parse(localStorage.getItem(`chenxi-kitchen-cooking-${r.slug}`) || '[]')
  } catch { checked.value = [] }
}, { immediate: true })

const bodyParts = computed(() =>
  current.value ? renderBody(current.value, { omitSteps: cooking.value }) : { before: '', after: '' },
)
const doneCount = computed(() => checked.value.filter(Boolean).length)
function toggleStep(i) {
  checked.value[i] = !checked.value[i]
  try {
    localStorage.setItem(
      `chenxi-kitchen-cooking-${current.value.slug}`,
      JSON.stringify(checked.value),
    )
  } catch {}
}
function resetSteps() {
  checked.value = []
  try { localStorage.removeItem(`chenxi-kitchen-cooking-${current.value.slug}`) } catch {}
}

// ---------- 灯箱 ----------
const lightbox = ref(null)
function onArticleClick(e) {
  if (e.target.tagName === 'IMG') lightbox.value = { src: e.target.src, alt: e.target.alt }
}
function onKey(e) {
  if (e.key === 'Escape') lightbox.value = null
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))

const cleanupClass = (c) => ({ 好洗: 'good', 一般: 'ok', 费劲: 'hard' })[c] || 'ok'
</script>

<template>
  <header class="topbar">
    <a class="brand" href="#/">
      <span class="brand-mark">🍳</span>
      <span class="brand-text">晨曦的厨房<small>chenxi-kitchen</small></span>
    </a>
    <nav class="nav">
      <a href="#/" :class="{ active: page.name !== 'taste' }">菜谱库</a>
      <a href="#/taste" :class="{ active: page.name === 'taste' }">口味档案</a>
      <a href="https://github.com/code-chenxi/chenxi-kitchen" target="_blank" rel="noreferrer">GitHub</a>
      <button class="theme-btn" :aria-label="theme === 'dark' ? '切到浅色' : '切到深色'" @click="toggleTheme">
        {{ theme === 'dark' ? '☀️' : '🌙' }}
      </button>
    </nav>
  </header>

  <main class="wrap">
    <!-- 首页 -->
    <template v-if="page.name === 'home'">
      <section class="hero">
        <h1>只收自己在家<br />真正做过的菜</h1>
        <p>每篇带实拍图、调味修正记录和下次改进。配方不是抄来的标准答案，是我家厨房里验证过的版本。</p>
        <div class="stats">
          <div class="stat"><strong>{{ testedCount }}</strong><span>已实测</span></div>
          <div class="stat"><strong>{{ toTryCount }}</strong><span>待尝试</span></div>
          <div class="stat"><strong>{{ recipes.length }}</strong><span>全部菜谱</span></div>
        </div>
      </section>

      <section class="toolbar">
        <div class="search">
          <span class="search-icon">⌕</span>
          <input v-model="query" type="search" placeholder="搜菜名、标签、食材…" aria-label="搜索菜谱" />
          <button v-if="query" class="clear" aria-label="清空搜索" @click="query = ''">✕</button>
        </div>
        <div class="chips" role="tablist" aria-label="筛选">
          <button
            v-for="p in presets" :key="p"
            class="chip" :class="{ active: preset === p }"
            @click="preset = p"
          >{{ p }}</button>
        </div>
        <div class="chips tags">
          <button
            v-for="t in allTags" :key="t"
            class="chip small" :class="{ active: activeTag === t }"
            @click="activeTag = activeTag === t ? '' : t"
          ># {{ t }}</button>
        </div>
      </section>

      <section v-if="filtered.length" class="grid">
        <article
          v-for="r in filtered" :key="r.slug"
          class="card" :class="{ placeholder: r.placeholder }"
          tabindex="0" role="button"
          :aria-label="r.placeholder ? `${r.title}，还没写配方` : `打开${r.title}`"
          @click="openRecipe(r)" @keydown.enter="openRecipe(r)"
        >
          <div class="cover">
            <img v-if="r.cover" :src="r.cover" :alt="r.title" loading="lazy" />
            <div v-else class="cover-fallback"><span>{{ r.title.replace(/^家常/, '').slice(0, 1) }}</span></div>
            <span class="badge" :class="r.status === '已实测' ? 'tested' : 'totry'">{{ r.status }}</span>
          </div>
          <div class="card-body">
            <h2>{{ r.title }}</h2>
            <p class="excerpt">{{ r.excerpt }}</p>
            <div class="tag-row">
              <span v-for="t in r.tags" :key="t" class="tag">{{ t }}</span>
            </div>
            <div class="meta-row">
              <span v-if="r.time">⏱ {{ r.time }}</span>
              <span v-if="r.difficulty">难度 {{ r.difficulty }}</span>
              <span v-if="r.cleanup" class="cleanup" :class="cleanupClass(r.cleanup)">洗碗 {{ r.cleanup }}</span>
            </div>
            <div v-if="r.timesCooked || r.rating || r.lastCooked" class="meta-row dim">
              <span v-if="r.timesCooked">做过 {{ r.timesCooked }} 次</span>
              <span v-if="r.rating">评分 {{ r.rating }} / 5</span>
              <span v-if="r.lastCooked">最近 {{ r.lastCooked }}</span>
            </div>
          </div>
        </article>
      </section>

      <section v-else class="empty">
        <div class="empty-icon">🍽️</div>
        <p v-if="preset === '清淡好洗' && !query && !activeTag">
          还没有清淡好洗的菜入仓，等第一道。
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
          <img :src="current.cover" :alt="current.title" />
          <span class="badge" :class="current.status === '已实测' ? 'tested' : 'totry'">{{ current.status }}</span>
        </div>
        <h1>{{ current.title }}</h1>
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
          <div v-if="current.rating"><span>评分</span><strong>{{ current.rating }} / 5</strong></div>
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
            <button class="btn ghost" @click="resetSteps">重置</button>
          </template>
        </div>

        <div class="article" @click="onArticleClick">
          <div v-html="bodyParts.before"></div>

          <template v-if="cooking">
            <h2>步骤</h2>
            <ol class="step-list">
              <li
                v-for="(s, i) in current.steps" :key="i"
                class="step" :class="{ done: checked[i] }"
              >
                <label>
                  <input type="checkbox" :checked="!!checked[i]" @change="toggleStep(i)" />
                  <span class="step-num">{{ i + 1 }}</span>
                  <span class="step-text" v-html="s.html"></span>
                </label>
                <div v-if="s.images.length" class="step-images">
                  <img
                    v-for="img in s.images" :key="img.src"
                    :src="img.src" :alt="img.alt" loading="lazy"
                    @click="lightbox = img"
                  />
                </div>
              </li>
            </ol>
            <p v-if="doneCount === current.steps.length && current.steps.length" class="all-done">
              🎉 全部做完，开饭！
            </p>
          </template>

          <div v-html="bodyParts.after"></div>
        </div>
      </article>
    </template>

    <!-- 详情不存在 -->
    <section v-else-if="page.name === 'detail'" class="empty">
      <div class="empty-icon">🤔</div>
      <p>这道菜还没入仓，或者链接写错了。</p>
      <a class="btn" href="#/">回菜谱库</a>
    </section>

    <!-- 口味档案 -->
    <template v-else>
      <section class="hero small">
        <h1>口味档案</h1>
        <p>写新配方、推荐菜之前先对一遍。洗碗也是成本。</p>
      </section>
      <section class="taste-grid">
        <div class="taste-card no">
          <div class="taste-icon">🚫</div>
          <h2>不吃</h2>
          <p>冬瓜、绿叶菜</p>
        </div>
        <div class="taste-card avoid">
          <div class="taste-icon">🧽</div>
          <h2>避开</h2>
          <p>红油重、难洗碗的</p>
        </div>
        <div class="taste-card ok">
          <div class="taste-icon">🧅</div>
          <h2>可以</h2>
          <p>紫洋葱，吸汁比肉还下饭</p>
        </div>
        <div class="taste-card home">
          <div class="taste-icon">🍚</div>
          <h2>主场</h2>
          <p>咸甜口的下饭菜，照烧这类</p>
        </div>
      </section>
      <p class="taste-note">
        每道菜都标了洗碗难度：好洗 / 一般 / 费劲。费劲的菜不是不能做，是偶尔想吃才做。
      </p>
    </template>
  </main>

  <footer class="footer">
    <span>chenxi-kitchen · 只收自己做过的菜</span>
    <a href="https://github.com/code-chenxi/chenxi-kitchen" target="_blank" rel="noreferrer">仓库</a>
  </footer>

  <div v-if="toast" class="toast" role="status">{{ toast }}</div>

  <div v-if="lightbox" class="lightbox" @click="lightbox = null">
    <img :src="lightbox.src" :alt="lightbox.alt" />
    <p v-if="lightbox.alt">{{ lightbox.alt }}</p>
    <button class="lightbox-close" aria-label="关闭大图">✕</button>
  </div>
</template>
