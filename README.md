# GitHub Star 管理器

一个 Chrome MV3 扩展：把 GitHub Stars 当成真正的书签库来用 —— 无限滚动浏览、搜索、多选，并把仓库归类进 GitHub Lists。

所有数据直接走 [GitHub GraphQL API](https://docs.github.com/en/graphql)，不经过任何第三方服务；Token 只保存在扩展自己的 `browser.storage.local` 里。

## 功能

- **浏览**：按星标时间倒序加载 Stars，固定高度卡片 + 虚拟滚动，几千个星标也不会卡；支持「加载更多」与滚动到底自动续页。
- **视图**：网格 / 列表两种布局一键切换；宽度档位（窄=单列、标准=两列、宽=最多四列）决定网格最多排几列，选择会存进 `browser.storage.local`，下次打开保持不变。
- **搜索**：按仓库名（`owner/name`）、描述和语言做本地过滤，匹配已加载的分页。
- **归类**：卡片右上角的「归类」菜单可多选列表（`menuitemcheckbox` 语义），乐观更新 + 失败回滚；列表名做徽标展示，超过 2 个折叠为 `+N`。归属尚未加载完成时菜单照常展开并说明「加载中」，不会点了没反应。
- **DeepWiki**：卡片操作区的书本图标直接跳 `https://deepwiki.com/<owner/repo>`，省去手动拼 URL。
- **列表视图**：点左侧列表只看该列表里的仓库，并支持「从当前列表移除」。
- **批量操作**：多选模式 → 全选已加载 / 批量归入列表 / 批量取消星标（带确认框）。
- **列表管理**：新建（名称、描述、私有）、重命名、删除；删除列表不会取消星标。
- **取消星标**：单卡片或批量，二次确认后调用 `removeStar`。
- **错误处理**：区分未填 Token、Token 失效、权限不足、限流（读取 `x-ratelimit-reset` 显示恢复时间）、404/422、502、5xx 与网络错误；5xx/网络错误才自动重试。
- **设置页**：Token 的保存 / 清除 / 有效性检查，失焦自动保存；popup 与 dashboard 共用同一套查询缓存策略。
- **界面**：基于 shadcn/ui 风格的本地组件层（Tailwind 4 设计令牌 + Radix 原语），按钮、输入框、复选框、徽标、弹窗、下拉菜单共用一套样式；归类菜单、确认框、批量条都是真组件，不是拼出来的 div。

## 安装（开发版）

```bash
npm install
npm run build
```

然后打开 `chrome://extensions` → 打开「开发者模式」→「加载已解压的扩展程序」→ 选择 `.output/chrome-mv3/`。

首次打开会自动进入设置页，填入 GitHub Token 后即可使用。

## 配置 Token

扩展需要访问 GitHub GraphQL，classic 与细粒度（fine-grained）PAT 都可用。

**classic**（勾选 `repo` 与 `user`）：

- 打开 [创建 classic Token 页面](https://github.com/settings/tokens/new?scopes=repo,user&description=GitHub%20Star%20Manager)，勾选 `repo` 与 `user`；
- 或手动：GitHub → Settings → Developer settings → Personal access tokens (classic) → Generate new token。

**细粒度**（权限更小，已实测可用）：

- 打开[创建细粒度 Token 页面](https://github.com/settings/personal-access-tokens/new?name=GitHub%20Star%20Manager&description=%E7%AE%A1%E7%90%86%20GitHub%20%E6%98%9F%E6%A0%87%E4%B8%8E%E5%88%97%E8%A1%A8&starring=write&expires_in=none)，只需 `Starring` 读写权限；
- 星标读取、Lists 查询与归类写入都在这一个权限下，不需要勾选任何仓库权限。

Token 权限与安全说明：

- 扩展只声明 `storage` 权限和 `https://api.github.com/*` 的 host 权限；
- Token 存在 `browser.storage.local`，不会上传到任何第三方；
- Token 拿到的是账号级权限，请只在本机使用，不要在共享电脑上保存。

## 开发

```bash
npm run dev      # WXT 开发模式（自动打开浏览器）
npm run build    # 生产构建 → .output/chrome-mv3/
npm run zip      # 打包 zip
npm run compile  # tsc --noEmit
npm run lint     # ESLint（flat config）
npm test         # Vitest（41 个单测）
```

要求 Node.js ≥ 20。

### 目录结构

```
entrypoints/
  background.ts          # 安装时打开设置页
  dashboard/             # 主界面（React）
    App.tsx              # 查询编排、乐观更新、批量操作
    main.tsx             # QueryClientProvider
    index.html
  popup/                 # 工具栏弹窗（账号概览 + 入口）
components/
  ui/                    # shadcn 风格基础组件（button/input/checkbox/badge/card/dialog/dropdown-menu/tooltip/skeleton）
  Sidebar.tsx            # 列表选择与管理
  RepoCard.tsx           # 固定 132px 高的仓库卡片
  RepoGrid.tsx           # 虚拟滚动网格
  ListMenu.tsx           # 归类菜单（Radix DropdownMenu，键盘可操作）
  SelectionBar.tsx       # 批量操作条
  ConfirmDialog.tsx      # Radix Dialog 确认框
  SettingsPanel.tsx      # Token 管理
hooks/
  useHashView.ts         # 视图 ↔ URL hash（刷新不丢设置页）
  useVirtualGrid.ts      # 固定行高网格虚拟化
lib/
  utils.ts               # cn()（clsx + tailwind-merge）
  github/
    client.ts            # GraphQL 客户端
    queries.ts           # 查询与分页（含上限保护）
    mutations.ts         # 列表/归类/取消星标
    errors.ts            # 错误分类与提示文案
    types.ts
  membership.ts          # 归属快照的纯函数（可单测）
  concurrency.ts         # 并发限流执行器
  storage.ts             # wxt storage（含旧键迁移）
  queryClient.ts         # 共用缓存/重试策略
tests/                   # Vitest 单测 + wxt storage 替身
docs/优化方案.md          # 问题清单、方案与实施状态
```

### 界面与设计系统

- **选型**：走 shadcn/ui 路线而不是 antd —— 项目已经是 Tailwind 4，shadcn 的组件是「复制进仓库的源码 + Radix 原语」，能直接用 Tailwind 令牌改样式；antd 会带入 1 MB 级运行时和自身的 CSS-in-JS 主题体系，对一个只有两个页面的扩展不划算。
- **令牌**：`app.css` 的 `:root` 定义语义色（`--background` / `--foreground` / `--card` / `--muted` / `--destructive` / `--sidebar*` 等），`@theme inline` 把它们映射成 Tailwind 的颜色类（`bg-card`、`text-muted-foreground`、`border-border`……）。改主题只改这一处。
- **基础组件**：`components/ui/` 是可改源码，不是被锁死的依赖；`lib/utils.ts` 的 `cn()` 负责合并 Tailwind 冲突类。
- **原语**：对话框与下拉菜单用 Radix（焦点陷阱、Esc、键盘导航、读屏语义都是现成的），复选框也是 Radix，避免自绘控件的可访问性坑。
- **必须转发 ref**：`components/ui/button.tsx` 用 `forwardRef`。Radix 的 `DropdownMenuTrigger asChild` 靠 ref 拿锚点元素，函数组件不转发 ref 会让弹层停在 `translate(0, -200%)`（视口外），症状是「点了完全没反应」。`tests/trigger-ref.test.tsx` 用正反两条断言锁住这个行为，改 Button 前先看它。

### 数据流与几个关键决定

1. **归属表是快照，不是每次渲染现算**：`buildMembershipMap` 把 `{ listId: repoId[] }` 反建成 `repoId → listId[]`，卡片、菜单、过滤都读这一份。快照会写到 `browser.storage.local`，TTL 10 分钟。
2. **写列表时必须是「完整集合」**：`updateUserListsForItem` 是全量覆盖语义。因此所有写入都从**点击前**的归属推导 `listIds`（`toggledListIds` / `removeRepoFromMembership`），绝不从乐观更新后的缓存里反推 —— 这正是 0.1.0 中归类会反转的根因。
3. **归属数据不可信时不允许写入**：`membershipReady` 为 false（首次加载未完成）时，归类菜单仍然展开，但只显示「列表归属加载中，请稍候…」，不渲染可勾选条目 —— 既不写入残缺集合，也不会让点击静默无反应。菜单能否弹出来还依赖 `Button` 转发 ref（见上一节）。
4. **读取有上限，超限报错而不是返回残缺集合**：列表 1000 个、单列表 2 万条仓库；超限时抛错并拒绝写入，因为残缺集合的全量覆盖会误删归属。
5. **精确失效**：归类成功只刷新 `['lists']`（更新计数），不回滚整张归属表；只有显式刷新、删除列表、批量操作才重取归属。

### 已知限制

- 列表视图里部分仓库的「星标于」日期依赖已加载的 Stars 分页，未加载时留空（GraphQL 的 `RepositoryConnection` 不带 `starredAt`）。
- 归属快照有 10 分钟 TTL：在网页端改了列表后，最多 10 分钟后才自动同步，或手动点刷新。
- 虚拟网格要求卡片高度固定（网格 164px / 列表 116px，见 `components/RepoCard.tsx` 的 `CARD_HEIGHT`，改高度要同步 `RepoGrid`），描述最多显示 2 行。
- 取消星标不可撤销。
- 目前只做了浅色主题（`html { color-scheme: light }`）；深色主题的令牌已经拆好，接入时补一组 `.dark` 变量即可。

## 许可

仓库尚未添加 LICENSE 文件。