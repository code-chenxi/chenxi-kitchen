// 厨房工作台 Service Worker：同源资源预缓存 + 运行时缓存，厨房没网也能看菜谱。
// 安装时解析 index.html 与 JS，把 JS/CSS/字体/实拍图一并预缓存（首访后即可离线）。
const CACHE = 'chenxi-kitchen-v3'
const BASE = '/chenxi-kitchen/'

async function precache() {
  const cache = await caches.open(CACHE)
  const urls = new Set([BASE, BASE + 'manifest.webmanifest',
    BASE + 'icons/icon-192.png', BASE + 'icons/icon-512.png'])
  try {
    const html = await (await fetch(BASE)).text()
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (m[1].startsWith(BASE)) urls.add(m[1])
    }
    // JS 里引用了字体与实拍图的打包文件名，一并预缓存
    for (const u of [...urls].filter((x) => x.endsWith('.js'))) {
      const js = await (await fetch(u)).text()
      for (const m of js.matchAll(/assets\/[\w.-]+\.(?:jpg|jpeg|png|webp|woff2)/g)) {
        urls.add(BASE + m[0])
      }
    }
    // CSS 里引用字体文件
    for (const u of [...urls].filter((x) => x.endsWith('.css'))) {
      const css = await (await fetch(u)).text()
      for (const m of css.matchAll(/url\(([^)]+)\)/g)) {
        const ref = m[1].replace(/["']/g, '')
        if (ref.startsWith(BASE)) urls.add(ref)
        else if (!ref.startsWith('data:') && ref.endsWith('.woff2')) urls.add(new URL(ref, location.origin + u).pathname)
      }
    }
  } catch { /* 预缓存失败不挡安装，运行时缓存兜底 */ }
  await Promise.allSettled([...urls].map((u) => cache.add(u)))
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return

  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(BASE, copy))
          return res
        })
        .catch(() => caches.match(BASE, { ignoreVary: true })),
    )
    return
  }

  e.respondWith(
    caches.match(e.request, { ignoreVary: true }).then((hit) => {
      const refresh = fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(e.request, copy))
          }
          return res
        })
        .catch(() => hit)
      return hit || refresh
    }),
  )
})
