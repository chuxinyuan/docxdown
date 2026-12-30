import * as yaml from 'js-yaml';

export interface ParsedQmd {
  frontmatter: Record<string, unknown>;
  body: string;
  warnings: string[];
}

export function parseQmd(source: string): ParsedQmd {
  const normalized = String(source || '').replace(/\r\n?/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { frontmatter: {}, body: normalized, warnings: [] };
  }
  const endMatch = /\n(?:---|\.\.\.)\s*(?:\n|$)/.exec(normalized.slice(4));
  if (!endMatch || endMatch.index === undefined) {
    return {
      frontmatter: {},
      body: normalized,
      warnings: ['qmd frontmatter 缺少结束标记，已按普通正文处理'],
    };
  }
  const yamlText = normalized.slice(4, 4 + endMatch.index);
  const bodyStart = 4 + endMatch.index + endMatch[0].length;
  const body = normalized.slice(bodyStart);
  try {
    const loaded = yaml.load(yamlText);
    const frontmatter =
      loaded && typeof loaded === 'object' && !Array.isArray(loaded)
        ? (loaded as Record<string, unknown>)
        : {};
    return { frontmatter, body, warnings: [] };
  } catch (error) {
    return {
      frontmatter: {},
      body,
      warnings: [
        `qmd frontmatter 解析失败：${error instanceof Error ? error.message : String(error)}`,
      ],
    };
  }
}
