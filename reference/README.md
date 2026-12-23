# 参考菜谱库

这里是 [HowToCook 程序员做饭指南](https://github.com/Anduin2017/HowToCook) 的菜谱快照，单独存放，**和我自己的菜谱（`recipes/`）严格分开**：这里的菜我没实测过，状态统一标「参考」，想做哪道先走「加入我的待尝试」开 Issue，做完再按模板建档进 `recipes/`。

- 来源：Anduin2017/HowToCook，许可 Unlicense（公共领域），每篇文末标原文链接
- 同步日期：2026-12-23，上游 commit `060a7433067336951686c23c9c0cf0bc87a32b`
- 导入 374 道（荤菜 111 / 素菜 65 / 主食 59 / 水产 28 / 早餐 25 / 汤 24 / 饮品 23 / 甜品 19 / 酱料 10 / 半成品 10），排除模板示例菜 1 篇
- 图片不复制进本仓库，主源 jsDelivr（cdn.jsdelivr.net/gh）链上游，失败自动切 raw.githubusercontent.com 双源兜底，列表封面取第一张图（374 道中 74 道有图、300 道原文没配图用占位）

## 风格转换规则

同步时把原文转成我们仓库的风格（`scripts/sync-howtocook.mjs`），只重组结构、用量火候数字原样保留：

- frontmatter：`title` 菜名、`slug` 稳定哈希、`tags` 分类、`difficulty` 由星级映射（★-★★ 简单 / ★★★ 中等 / ★★★★+ 费功夫）、`calories` 原文有才填、`status: 参考`、`source/source_url` 来源
- 正文：标题 + 简介 → `## 食材`（合并必备原料与计算用量，计算为准，说明行保留）→ `## 准备`（原文明确的预处理小节才拆）→ `## 步骤`（原文操作）→ `## 火候要点`（原文附加内容）→ 来源标注
- 不加「调味修正记录/下次改进」，那是我自己菜谱才有的

## 重新同步

```bash
node scripts/sync-howtocook.mjs
```

只读拉取上游 `dishes/` 的 Markdown 文本（GitHub API + raw），重新生成 `reference/howtocook/` 与站点数据 `public/reference/`。上游更新后重跑即可，slug 稳定不变。
