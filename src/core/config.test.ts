import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CONFIG,
  configFromFrontmatter,
  mergeConfigs,
  parseConfigText,
} from './config';

describe('config parsing', () => {
  it('parses yaml config and reports unknown keys', () => {
    const result = parseConfigText(
      `title-zh: 测试论文
author-zh: 张三
year: 2026
blind: true
unknown-key: 1
`,
      'config.yaml'
    );
    expect(result.config['title-zh']).toBe('测试论文');
    expect(result.config['author-zh']).toBe('张三');
    expect(result.config.blind).toBe(true);
    expect(result.warnings).toContain('未识别的配置项：unknown-key');
  });

  it('parses json config and rejects invalid field types', () => {
    const result = parseConfigText(
      JSON.stringify({ 'title-zh': 'JSON 论文', system: 'linux' }),
      'config.json'
    );
    expect(result.config.system).toBe('linux');
    expect(() => parseConfigText('{"blind": "yes"}', 'bad.json')).toThrow(
      /校验失败/
    );
  });

  it('merges defaults, imported config, and frontmatter overrides', () => {
    const imported = parseConfigText('title-zh: 导入标题\nauthor-zh: 张三').config;
    const front = configFromFrontmatter({
      'title-zh': 'frontmatter 标题',
      'student-id': 2026001,
    }).config;
    const merged = mergeConfigs(imported, front);
    expect(merged['title-zh']).toBe('frontmatter 标题');
    expect(merged['author-zh']).toBe('张三');
    expect(merged.system).toBe(DEFAULT_CONFIG.system);
  });
});
