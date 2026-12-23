<script setup>
import { tips } from '../tips.js'
</script>

<template>
    <section class="hero small">
      <h1>厨房技巧</h1>
      <p>参考 <a class="inline-link" href="https://github.com/Anduin2017/HowToCook" target="_blank" rel="noreferrer">HowToCook 程序员做饭指南</a> 改写浓缩，挑我家厨房用得上的。</p>
    </section>
    <section class="tips-grid">
      <article v-for="t in tips" :key="t.title" class="tip-card">
        <div class="tip-head"><span class="tip-icon">{{ t.icon }}</span><h2>{{ t.title }}</h2></div>
        <p class="tip-intro">{{ t.intro }}</p>
        <ul>
          <li v-for="pt in t.points" :key="pt">{{ pt }}</li>
        </ul>
        <a class="tip-source" :href="t.source.url" target="_blank" rel="noreferrer">
          来源：{{ t.source.name }} ↗
        </a>
      </article>
    </section>
</template>
