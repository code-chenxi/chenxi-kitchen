<script setup>
import { computed } from 'vue'

const props = defineProps({
  recipe: { type: Object, required: true },
  fav: { type: Boolean, default: false },
  query: { type: String, default: '' },
  index: { type: Number, default: 0 },
})
defineEmits(['open', 'toggle-fav'])

const cleanupClass = computed(() =>
  props.recipe.cleanup === '好洗' ? 'good' : props.recipe.cleanup === '费劲' ? 'hard' : 'ok',
)
function highlight(text) {
  const q = props.query.trim()
  if (!q) return text
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return text
  return text.slice(0, i) + '<mark>' + text.slice(i, i + q.length) + '</mark>' + text.slice(i + q.length)
}
</script>

<template>
  <article
    class="card" :class="{ placeholder: recipe.placeholder }"
    :style="{ animationDelay: Math.min(index, 8) * 60 + 'ms' }"
    @click="$emit('open', recipe)"
  >
    <div class="cover">
      <img v-if="recipe.cover" :src="recipe.cover" :alt="recipe.title" loading="lazy" decoding="async" />
      <div v-else class="cover-fallback">
        <span class="ph-icon">🍽</span>
        <strong>{{ recipe.title }}</strong>
        <small>{{ recipe.status }} · 还没实拍图</small>
      </div>
      <span class="badge" :class="recipe.status === '已实测' ? 'tested' : 'totry'">{{ recipe.status }}</span>
      <button
        v-if="!recipe.placeholder" class="fav-btn" :class="{ on: fav }"
        :aria-label="fav ? `取消收藏${recipe.title}` : `收藏${recipe.title}`"
        @click="$emit('toggle-fav', recipe, $event)"
      >{{ fav ? '★' : '☆' }}</button>
    </div>
    <div class="card-body">
      <h2>
        <a v-if="!recipe.placeholder" :href="`#/recipe/${recipe.slug}`" @click.stop v-html="highlight(recipe.title)"></a>
        <button v-else class="title-btn" @click.stop="$emit('open', recipe)" v-html="highlight(recipe.title)"></button>
      </h2>
      <p class="excerpt" v-html="highlight(recipe.excerpt)"></p>
      <div class="tag-row">
        <span v-for="t in recipe.tags" :key="t" class="tag" v-html="highlight(t)"></span>
      </div>
      <div class="meta-row">
        <span v-if="recipe.time">⏱ {{ recipe.time }}</span>
        <span v-if="recipe.difficulty">难度 {{ recipe.difficulty }}</span>
        <span v-if="recipe.cleanup" class="cleanup" :class="cleanupClass">洗碗 {{ recipe.cleanup }}</span>
      </div>
      <div v-if="recipe.timesCooked || recipe.rating || recipe.lastCooked" class="meta-row dim">
        <span v-if="recipe.timesCooked">做过 {{ recipe.timesCooked }} 次</span>
        <span v-if="recipe.rating" class="stars">{{ '★'.repeat(Math.round(recipe.rating)) }}{{ '☆'.repeat(5 - Math.round(recipe.rating)) }} {{ recipe.rating }}</span>
        <span v-if="recipe.lastCooked">最近 {{ recipe.lastCooked }}</span>
      </div>
    </div>
  </article>
</template>
