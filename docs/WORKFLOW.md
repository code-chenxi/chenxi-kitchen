# 仓库规范（Issue + PR）

这个仓库跟我的其他仓库一样走 Issue + PR，但按家常菜的体量做减法：不设 `dev` 分支，合并即发布，远程只留 `main`。

## 流程

1. **先开 Issue**，标题中文，带类型前缀：
   - `[新配方] 菜名`
   - `[改良] 菜名 + 改什么`
   - `[待尝试] 菜名`（只挂着想做，还没动手的）
   - `[框架] ...`（仓库结构、规范类）
2. **Issue 基本信息填全**：标签、Assignee（`code-chenxi`）、里程碑，正文写清目标、范围、验收。
3. **开分支**：新配方 `recipe/<slug>`，改良 `improve/<slug>`，框架 `framework/<slug>`。slug 用英文，菜名标题写在文档里，避免中文文件名在链接里变成编码串。
4. **写配方**：从 `templates/recipe-template.md` 复制到 `recipes/<slug>.md`，平铺一层，不分子文件夹；图片放 `assets/<slug>/`，上传前去掉 EXIF 并压缩（长边 ≤ 1600px）。
5. **同步 README**：索引（最近做过/已实测/快手/下饭/清淡好洗/待尝试）和全部菜谱表一起更新，不留到以后。
6. **Commit** 英文，带 Issue 号：`feat(recipe): add onion teriyaki chicken thigh (#2)`；改良用 `fix(recipe): ...`，框架用 `docs: ...` / `chore: ...`。
7. **提 PR** 合并到 `main`，PR 正文写 `Closes #<Issue号>`，标签/Assignee/里程碑与 Issue 一致。合并后删远程分支。

## 标签

| 标签 | 含义 |
| --- | --- |
| `recipe:new` | 新增一道配方 |
| `recipe:improve` | 改良已有配方（调味/火候/步骤） |
| `to-try` | 想做但还没做过 |
| `tested` | 已在家实测过 |
| `framework` | 仓库框架与规范 |
| `docs` | 文档 |

## 里程碑与版本

- `v0.1.0`：框架落地 + 第一道实测配方
- 攒到 10 道已实测配方再打 tag 发 release，不为仪式感刷版本

## 配方写作约定

- 只写自己做过的版本；没做过的标 `status: 待尝试`，不冒充实测
- 调味改动记进该篇的「调味修正记录」并带日期，正文同步成最新版
- 食材用量写勺数也写克数（能称就称），下次照着做不用猜
- 新配方先对 README 的口味档案：不吃冬瓜、绿叶菜，避开红油重难洗碗的

## 厨房工作台（GitHub Pages）

站点 https://code-chenxi.github.io/chenxi-kitchen/ ，源码在仓库根目录（`index.html` + `src/`，Vite + Vue 3 + marked）。

- **加菜不用改页面**：构建时自动扫描 `recipes/*.md` 解析文档头（frontmatter），`assets/<slug>/` 的实拍图自动打包。按上面流程加完配方合并到 `main`，GitHub Actions（`.github/workflows/deploy.yml`）自动构建部署，页面自己更新。
- 文档头字段就是页面数据：`tags` 进筛选、`time` 判快手（≤30 分钟）、`cleanup: 好洗` 进清淡好洗、`status` 分已实测/待尝试，填准页面才准。
- 蒜香鸡翅目前是页面里的占位卡片（`src/recipes.js` 的 `PLACEHOLDERS`）；等它的配方文件入仓，占位自动消失，不用删代码。
- 本地预览：`npm install && npm run dev`；构建验证：`npm run build`。`node_modules/`、`dist/` 不入仓。

## 参考菜谱库同步

`reference/howtocook/` 是 HowToCook 的转换快照，不要手改里面的文件（重跑同步会覆盖）。更新方法：`node scripts/sync-howtocook.mjs`，它只读拉取上游 Markdown、转成我们风格、同时生成站点数据 `public/reference/`；转换规则和对账口径见 `reference/README.md`。参考菜想转正：走 `[待尝试]` Issue，做完按模板在 `recipes/` 建档，不直接把参考文件挪过去。
