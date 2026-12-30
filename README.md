# docxdown

> Markdown / qmd 驱动的学位论文写作、实时预览与 DOCX 导出工具  
> 在线 Web 应用，预览和 DOCX 生成均使用 TypeScript 在浏览器端完成。

## 1. 项目简介

docxdown 是一个面向毕业论文、学术论文等长文档的在线写作工作台：

- 左侧 Activity Bar + 资源管理器，多文件管理论文项目；
- 中间主编辑区采用类似 VS Code 的标签页，可切换 `.qmd` 文件、`config.yaml` 以及预留的 AI 对话标签；
- 左侧编辑 qmd 源码，右侧实时渲染 A4 论文预览；
- 支持导入 YAML / JSON 配置文件；
- 支持在浏览器端直接生成并下载 `.docx`；
- 参考 `pku-thesis-pass` 的论文配置字段和版式规范，逐步实现论文写作能力。

当前版本是纯静态前端 SPA，不需要后端服务、R 或 Typst 运行时。

## 2. 当前功能

### 2.1 工作区布局

- 最左侧 VS Code 风格 Activity Bar：
  - 资源管理器
  - 大纲
  - 配置
  - AI 对话
  - 论文预览开关（眼睛图标）
  - 导出 DOCX
  - GitHub 仓库
  - 底部用户头像（预留登录）
- 侧边栏：
  - 资源管理器：文件树、新建章节、导入 qmd、重命名和删除章节；
  - 大纲：从合并后的论文 AST 提取标题；
  - 配置：查看当前生效配置、导入配置和提示信息；
  - 桌面端支持收起/展开，移动端使用抽屉。
- 主编辑区：
  - VS Code 风格标签栏：文件标签 + AI 对话标签；
  - 支持切换、关闭、标签状态持久化；
  - AI 对话区域当前为占位界面，后续接入大模型会话。
- 可拖动调整宽度：
  - 资源管理器与编辑区之间；
  - 编辑区与预览区之间；
  - 双击分隔条恢复默认宽度；
  - 宽度状态保存到 `localStorage`。
- 右侧预览区：
  - 顶部工具栏：眼睛图标、论文预览、普通/盲审模式、缩放、重新渲染、关闭预览；
  - 点击最右侧 X 关闭预览，点击 Activity Bar 眼睛重新打开；
  - 支持 50%–160% 缩放；
  - 移动端支持全屏预览覆盖层。

### 2.2 项目与文件

默认项目结构：

```text
thesis.qmd
config.yaml
chapters/
  01-introduction.qmd
  02-system-design.qmd
  03-conclusion.qmd
```

- `thesis.qmd`：论文入口，使用 Quarto 风格 include 组织章节：
  ```markdown
  {{< include chapters/01-introduction.qmd >}}
  ```
- `config.yaml`：论文元数据配置，单独存放标题、作者、学校、专业、导师、年月等字段；
- `chapters/*.qmd`：每个章节独立文件；
- 支持嵌套 include、缺失 include 提示和循环 include 检测；
- 重命名或删除章节时自动同步 `thesis.qmd` 中的 include；
- `thesis.qmd` 和 `config.yaml` 受保护，不能删除或重命名。

### 2.3 qmd 编辑

- CodeMirror 6；
- VS Code Light 风格行号和当前行高亮；
- qmd / Markdown 语法高亮：
  - 标题、强调、粗体、链接、代码、引用等；
  - YAML frontmatter；
  - `{{< include ... >}}`；
  - `#|` chunk options；
  - 行内/块级公式 `$...$`、`$$...$$`；
  - 引用和交叉引用 `[@key]`、`@fig-xxx`、`@tbl-xxx` 等；
- `config.yaml` 自动使用 YAML 语法高亮；
- 编辑区光标或滚动位置同步到右侧预览对应段落。

### 2.4 论文预览

- 右侧 A4 页面实时预览；
- 支持：
  - 封面（标题、作者、学校、专业、导师、年月）；
  - 盲审模式基础隐藏；
  - 章节标题、段落、列表、引用块、代码块、表格；
  - KaTeX 公式渲染；
  - 普通/盲审模式切换显示；
- 预览 DOM 带 `data-source-line` 标记，用于编辑区和预览区滚动同步；
- 当前使用浏览器端 CSS 分页，后续可引入 Paged.js 增强分页效果。

### 2.5 配置管理

- 支持 YAML / JSON 配置文件导入；
- 使用 zod 校验配置字段；
- 导入 YAML 直接写入项目中 `config.yaml`；
- 导入 JSON 会校验并转换为 YAML 写入 `config.yaml`；
- 兼容 `pku-thesis-pass` 常见字段；
- 配置优先级：
  ```text
  默认配置 < config.yaml < 导入覆盖配置 < qmd frontmatter
  ```
- 旧项目如果只有 qmd frontmatter，会尝试迁移生成 `config.yaml`。

### 2.6 DOCX 导出

- 纯 TypeScript + `docx` / JSZip 在浏览器端生成；
- 动态加载生成模块，减少首屏体积；
- 当前支持：
  - A4 页面与页边距；
  - 封面；
  - 标题、正文、列表、表格、公式文本；
  - 盲审模式隐藏部分封面信息；
  - 普通模式页脚页码；
- 导出入口位于最左侧 Activity Bar 的下载按钮；
- 后续计划支持：
  - 公式转 OMML；
  - 目录域、页码分节；
  - 参考文献 GB/T 7714；
  - 图表题注、交叉引用；
  - 脚注、定理环境、子图、长表续表；
  - Web Worker 后台生成。

### 2.7 数据保存

- 项目文件、配置、标签页、Activity Bar 状态、侧边栏宽度、预览宽度和预览可见状态保存到 `localStorage`；
- 支持旧版单文件项目数据迁移；
- 后续计划升级 IndexedDB，并支持项目导入/导出。

## 3. 技术栈

| 层级 | 技术 |
| --- | --- |
| 前端框架 | Vue 3 + TypeScript + Vite |
| 状态管理 | Pinia |
| 编辑器 | CodeMirror 6 |
| Markdown / qmd 解析 | unified + remark-parse + remark-gfm + remark-math |
| 公式预览 | KaTeX |
| YAML / 配置校验 | js-yaml + zod |
| DOCX 生成 | docx + JSZip（浏览器端动态加载） |
| 测试 | Vitest |
| 样式 | 原生 CSS / CSS 变量 |

## 4. 目录结构

```text
src/
├─ core/
│  ├─ config.ts          # 配置 schema、YAML/JSON 解析、合并
│  ├─ qmd.ts             # qmd frontmatter 拆分
│  ├─ project.ts         # 项目文件模型、include 解析、路径处理
│  ├─ sample.ts          # 默认论文项目和示例章节
│  ├─ thesis.ts          # 论文模型、封面、预览渲染、源码行标记
│  ├─ docx.ts            # 纯 TS DOCX 生成
│  └─ *.test.ts
├─ stores/
│  ├─ project.ts         # 项目文件 CRUD、持久化
│  ├─ editor.ts          # 预览、配置导入、导出状态
│  └─ workspace.ts       # Activity Bar、标签页、宽度、预览状态
├─ components/
│  ├─ ActivityBar.vue
│  ├─ FileExplorer.vue
│  ├─ OutlinePanel.vue
│  ├─ ConfigPanel.vue
│  ├─ MainTabs.vue
│  ├─ QmdEditor.vue
│  ├─ ThesisPreview.vue
│  └─ AiChatPanel.vue
├─ App.vue
└─ style.css
```

## 5. 快速开始

```bash
cd /mnt/sharedisk/Project/docxdown
pnpm install
pnpm dev
```

浏览器打开 Vite 输出的本地地址即可使用。

### 常用命令

```bash
pnpm dev      # 开发服务器
pnpm test     # Vitest 测试
pnpm build    # 类型检查 + 生产构建
pnpm preview  # 预览生产构建
```

## 6. 配置字段说明

`config.yaml` 主要字段参考 `pku-thesis-pass`：

```yaml
title-zh: 基于 Markdown 的学位论文写作方法研究
title-en: Research on Thesis Writing with Markdown
author-zh: 张三
author-en: Zhang San
student-id: "2026000001"
school: 北京大学
major-zh: 计算机科学与技术
major-en: Computer Science and Technology
supervisor-zh: 李四
supervisor-en: Li Si
degree-type: academic
year: 2026
month: 6
system: windows
blind: false
preview: true
first-line-indent: 2em
always-start-odd: true
outline-depth: 3
bib-style: numeric
bib-version: "2025"
```

还支持 `blind-id`、`thesis-name`、`header-text`、`direction`、`achievements`、`word-count`、`supplements`、`use-latexref`、`bib-file`、`bib-cn-first`、`bib-pinyin-override` 等字段。

## 7. 后续规划

### 论文内容与排版

- [ ] 摘要、Abstract、目录、参考文献、致谢、成果页、声明页；
- [ ] 分节、页码格式、奇偶页页眉页脚；
- [ ] 章节自动编号、按章编号图表；
- [ ] 公式 OMML 输出；
- [ ] 参考文献 BibTeX / CSL / GB/T 7714；
- [ ] 图表题注、交叉引用、脚注；
- [ ] 子图、定理环境、长表跨页续表；
- [ ] 图片和附件资源管理。

### 编辑器与协作

- [ ] AI 对话区域接入大模型流式会话；
- [ ] AI 修改应用到 qmd 文件；
- [ ] 项目导入/导出 ZIP；
- [ ] IndexedDB 存储与版本历史；
- [ ] Web Worker 导出 DOCX；
- [ ] 账号登录、云端保存、分享预览。

## 8. 开发约定

- 文档和交互优先使用中文；
- 代码按 `core`（纯 TS 业务核心）、`stores`、`components` 分层；
- 修改后运行 `pnpm test` 和 `pnpm build`；
- 保持预览与 DOCX 使用同一套论文模型和配置，新功能先补核心测试再接入界面。
