<script setup>
defineProps({ cookLog: { type: Array, default: () => [] } })
</script>

<template>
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
    <h2 class="taste-sub">本机做菜记录</h2>
    <div v-if="cookLog.length" class="cook-log">
      <p v-for="(e, i) in cookLog.slice(0, 10)" :key="i">
        <span>{{ e.date }}</span>
        <a :href="`#/recipe/${e.slug}`">{{ e.title }}</a>
      </p>
      <p class="dim">只存在这台设备的浏览器里；仓库里的实测次数才是准数，做完记得回仓库更新。</p>
    </div>
    <p v-else class="dim">还没有本地记录。做菜模式全部勾完后可以记一次。</p>
    <h2 class="taste-sub">洗碗难度三档</h2>
    <div class="cleanup-scale">
      <div class="scale-row"><span class="scale-name good">好洗</span><div class="scale-bar"><i style="width:22%"></i></div><p>油少、锅好刷，日常菜的标准</p></div>
      <div class="scale-row"><span class="scale-name ok">一般</span><div class="scale-bar"><i style="width:55%"></i></div><p>趁热冲一下就好，别放凉</p></div>
      <div class="scale-row"><span class="scale-name hard">费劲</span><div class="scale-bar"><i style="width:92%"></i></div><p>偶尔想吃才做，做之前先想清楚</p></div>
    </div>
</template>
