import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';

import { generateDocxBlob } from './docx';
import { parseQmd } from './qmd';
import { renderQmdPreview } from './thesis';

const SAMPLE = `---
title-zh: 测试学位论文
author-zh: 张三
school: 北京大学
---

# 第一章 绪论

## 1.1 研究背景

这是一段正文，包含 $E = mc^2$。

| 列 | 值 |
| --- | --- |
| A | 1 |
`;

describe('qmd preview and docx export', () => {
  it('splits frontmatter from body', () => {
    const parsed = parseQmd(SAMPLE);
    expect(parsed.frontmatter['title-zh']).toBe('测试学位论文');
    expect(parsed.body).toContain('# 第一章 绪论');
  });

  it('renders cover and markdown with katex', async () => {
    const { html } = await renderQmdPreview(SAMPLE);
    expect(html).toContain('class="thesis-page cover-page"');
    expect(html).toContain('测试学位论文');
    expect(html).toContain('第一章 绪论');
    expect(html).toContain('katex');
    expect(html).toContain('<table');
    expect(html).toContain('data-source-line');
  });

  it('generates a valid docx package', async () => {
    const blob = await generateDocxBlob(SAMPLE);
    const buffer = Buffer.from(await blob.arrayBuffer());
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
    const zip = await JSZip.loadAsync(buffer);
    expect(zip.file('word/document.xml')).toBeTruthy();
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('测试学位论文');
    expect(xml).toContain('第一章 绪论');
  });

  it('hides cover identity fields in blind mode', async () => {
    const { html } = await renderQmdPreview(SAMPLE, { blind: true });
    expect(html).toContain('测试学位论文');
    expect(html).not.toContain('作者：');
    expect(html).not.toContain('2026000001');
  });
});
