export const SAMPLE_CONFIG_YAML = `title-zh: 基于 Markdown 的学位论文写作方法研究
title-en: Research on Thesis Writing with Markdown
author-zh: 张三
student-id: "2026000001"
school: 北京大学
major-zh: 计算机科学与技术
supervisor-zh: 李四
year: 2026
month: 6
`;

export const SAMPLE_THESIS_QMD = `{{< include chapters/01-introduction.qmd >}}

{{< include chapters/02-system-design.qmd >}}

{{< include chapters/03-conclusion.qmd >}}
`;

export const SAMPLE_CHAPTERS: Record<string, string> = {
  'chapters/01-introduction.qmd': `# 第一章 绪论

## 1.1 研究背景

Markdown 是一种轻量级标记语言，适合用于结构化、可版本管理的学术写作。本文研究基于 qmd 文档的在线写作与 DOCX 导出流程。

## 1.2 研究方法

本文采用设计科学方法，围绕以下问题展开：

- 文档源格式设计
- 实时预览与 Word 导出的一致性
- 公式、图表和参考文献处理

行内公式示例：$E = mc^2$。
`,
  'chapters/02-system-design.qmd': `# 第二章 系统设计

## 2.1 总体架构

系统由 qmd 解析器、论文预览器、配置管理器和 DOCX 生成器组成。

$$
\\int_a^b f(x)\\,dx = F(b) - F(a)
$$

| 模块 | 职责 |
| --- | --- |
| 解析器 | qmd 转 AST |
| 预览器 | AST 转 HTML |
| 生成器 | AST 转 DOCX |
`,
  'chapters/03-conclusion.qmd': `# 第三章 结论

本文完成了基于浏览器端 TypeScript 的论文写作与预览流程，后续将继续补充目录、参考文献、公式 OMML、图表编号和盲审等功能。
`,
};
