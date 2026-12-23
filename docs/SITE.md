# 厨房工作台站点结构

线上：https://code-chenxi.github.io/chenxi-kitchen/ （push main 自动部署）

## 数据流

- 我的菜谱：`recipes/*.md` + `assets/<slug>/` 实拍图，构建时 `import.meta.glob` 扫描解析，加菜 = 加一个 Markdown，页面自动出现。`cover:` frontmatter 可指定封面图，没指定用第一张。
- 参考菜谱库：`reference/howtocook/` 是 HowToCook 转换快照，`public/reference/` 是站点懒加载的 JSON（索引 + 每道详情），由 `scripts/sync-howtocook.mjs` 生成，不要手改。图片主源 jsDelivr 链上游、raw 兜底，不入库；374 道中 74 道有图。
- 厨房技巧：`src/tips.js` 手工浓缩卡片，标来源。

## 代码

- `src/App.vue`：页面与交互（hash 路由 `#/` 菜谱库、`#/recipe/<slug>`、`#/reference`、`#/reference/<slug>`、`#/tips`、`#/taste`、`#/menu` 本周菜单）
- `src/recipes.js`：数据层（glob 扫描、渲染、做菜模式分段）
- `src/components/`：RecipeCard / TipsPage / TastePage
- `src/lib/parse.js`：纯解析函数（frontmatter/计时器/食材/份量换算），`tests/parse.test.mjs` 覆盖，`npm test`
- `src/style.css`：清爽工具风设计系统（白底、深青绿强调、JetBrains Mono 自托管）
- `public/sw.js`：PWA 离线缓存（预缓存壳与资源，运行时缓存参考库 JSON）

## 维护

- 改页面：开 Issue + 分支 + PR，CI 跑 `npm test` + build，合并后 Pages 自动部署。
- 同步参考库：`node scripts/sync-howtocook.mjs` 后走同样的 PR 流程。
- 本地预览：`npm run dev` 或 `npm run build && npm run preview`。

本地状态（localStorage，只存本机）：主题、收藏、做菜勾选、最近看过、做菜记录、本周菜单。仓库 Markdown 才是实测准数。
