import { describe, expect, it } from 'vitest';

import { parseConfigText } from './config';
import {
  CONFIG_FILE,
  ROOT_QMD,
  createDefaultProject,
  projectConfigText,
  resolveProjectSource,
  type ThesisProject,
} from './project';

describe('project files and includes', () => {
  it('stores thesis metadata in config.yaml and resolves chapters in order', () => {
    const project = createDefaultProject();
    expect(project.files.some((file) => file.path === CONFIG_FILE)).toBe(true);
    const config = parseConfigText(
      projectConfigText(project),
      CONFIG_FILE
    ).config;
    expect(config['title-zh']).toBe('基于 Markdown 的学位论文写作方法研究');
    expect(config.school).toBe('北京大学');
    const root = project.files.find((file) => file.path === ROOT_QMD);
    expect(root?.content.startsWith('---')).toBe(false);
    const result = resolveProjectSource(project);
    expect(result.warnings).toEqual([]);
    expect(result.source).not.toContain('title-zh:');
    expect(result.source).toContain('# 第一章 绪论');
    expect(result.source).toContain('# 第二章 系统设计');
    expect(result.source).toContain('# 第三章 结论');
    expect(result.source.indexOf('# 第一章')).toBeLessThan(
      result.source.indexOf('# 第二章')
    );
  });

  it('reflects chapter order changes and missing includes', () => {
    const project: ThesisProject = {
      activePath: ROOT_QMD,
      files: [
        {
          path: ROOT_QMD,
          content:
            '---\ntitle-zh: 测试\n---\n\n{{< include chapters/b.qmd >}}\n\n{{< include chapters/a.qmd >}}\n',
        },
        { path: 'chapters/a.qmd', content: '# A 章节\n\n内容 A' },
        { path: 'chapters/b.qmd', content: '# B 章节\n\n内容 B' },
      ],
    };
    const result = resolveProjectSource(project);
    expect(result.source.indexOf('# B 章节')).toBeLessThan(
      result.source.indexOf('# A 章节')
    );

    const missing = resolveProjectSource({
      activePath: ROOT_QMD,
      files: [
        {
          path: ROOT_QMD,
          content: '{{< include chapters/not-found.qmd >}}',
        },
      ],
    });
    expect(missing.warnings.some((item) => item.includes('找不到 include'))).toBe(
      true
    );
  });

  it('detects include cycles', () => {
    const result = resolveProjectSource({
      activePath: ROOT_QMD,
      files: [
        { path: ROOT_QMD, content: '{{< include chapters/a.qmd >}}' },
        {
          path: 'chapters/a.qmd',
          content: '{{< include b.qmd >}}',
        },
        {
          path: 'chapters/b.qmd',
          content: '{{< include a.qmd >}}',
        },
      ],
    });
    expect(result.warnings.some((item) => item.includes('循环 include'))).toBe(
      true
    );
  });
});
