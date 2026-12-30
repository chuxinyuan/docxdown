import { parseQmd } from './qmd';
import {
  SAMPLE_CHAPTERS,
  SAMPLE_CONFIG_YAML,
  SAMPLE_THESIS_QMD,
} from './sample';

export interface ProjectFile {
  path: string;
  content: string;
}

export interface ThesisProject {
  files: ProjectFile[];
  activePath: string;
}

export interface ProjectResolveResult {
  source: string;
  warnings: string[];
}

export const ROOT_QMD = 'thesis.qmd';
export const CONFIG_FILE = 'config.yaml';

export function createDefaultProject(): ThesisProject {
  const files: ProjectFile[] = [
    { path: ROOT_QMD, content: SAMPLE_THESIS_QMD },
    { path: CONFIG_FILE, content: SAMPLE_CONFIG_YAML },
    ...Object.entries(SAMPLE_CHAPTERS).map(([path, content]) => ({
      path,
      content,
    })),
  ];
  return { files, activePath: ROOT_QMD };
}

export function projectConfigText(project: ThesisProject): string {
  return (
    project.files.find((file) => file.path === CONFIG_FILE)?.content || ''
  );
}

export function normalizeProjectPath(value: string): string {
  const cleaned = String(value || '')
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '')
    .trim();
  const parts: string[] = [];
  for (const part of cleaned.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.join('/');
}

function dirname(filePath: string): string {
  const index = filePath.lastIndexOf('/');
  return index < 0 ? '' : filePath.slice(0, index);
}

function joinPath(baseDir: string, relative: string): string {
  return normalizeProjectPath(baseDir ? `${baseDir}/${relative}` : relative);
}

const INCLUDE_SOURCE =
  '^[ \\t]*\\{\\{<[ \\t]*include[ \\t]+["\']?([^"\'\\s>]+)["\']?[ \\t]*>\\}\\}[ \\t]*$';

function includeRegex(): RegExp {
  return new RegExp(INCLUDE_SOURCE, 'gm');
}

export function extractIncludes(content: string): string[] {
  const includes: string[] = [];
  const text = String(content || '');
  const pattern = includeRegex();
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    includes.push(match[1].trim());
  }
  return includes;
}

export function resolveProjectSource(
  project: ThesisProject
): ProjectResolveResult {
  const warnings: string[] = [];
  const byPath = new Map(project.files.map((file) => [file.path, file]));
  const root = byPath.get(ROOT_QMD) || project.files[0];
  if (!root) {
    return {
      source: '',
      warnings: ['项目中没有 qmd 文件'],
    };
  }

  const visiting = new Set<string>();
  const resolveFile = (path: string, stack: string[]): string => {
    const file = byPath.get(path);
    if (!file) {
      warnings.push(`找不到 include 文件：${path}`);
      return '';
    }
    if (visiting.has(path)) {
      warnings.push(`检测到循环 include：${[...stack, path].join(' → ')}`);
      return '';
    }
    visiting.add(path);
    const parsed = parseQmd(file.content);
    if (parsed.warnings.length) warnings.push(...parsed.warnings);
    const isRoot = path === root.path;
    const output: string[] = [];
    if (isRoot && file.content.startsWith('---')) {
      // 保留根文件 frontmatter，供后续构建论文模型解析
      const endMark = /\n(?:---|\.\.\.)\s*(?:\n|$)/.exec(
        file.content.slice(4)
      );
      if (endMark) {
        const endIndex = 4 + endMark.index + endMark[0].length;
        output.push(file.content.slice(0, endIndex).trimEnd());
      }
    }
    let lastIndex = 0;
    let hasInclude = false;
    const pattern = includeRegex();
    let match: RegExpExecArray | null;
    const body = parsed.body;
    while ((match = pattern.exec(body)) !== null) {
      hasInclude = true;
      const textBefore = body.slice(lastIndex, match.index).trim();
      if (textBefore) output.push(textBefore);
      const includePath = joinPath(dirname(path), match[1].trim());
      const included = resolveFile(includePath, [...stack, path]).trim();
      if (included) output.push(included);
      lastIndex = match.index + match[0].length;
    }
    const rest = body.slice(lastIndex).trim();
    if (rest) output.push(rest);
    if (!hasInclude && !isRoot && rest) {
      // 普通章节文件，直接输出其正文
    }
    visiting.delete(path);
    return output.join('\n\n').trim();
  };

  const source = resolveFile(root.path, []).trimEnd() + '\n';
  return { source, warnings };
}

export function pathBasename(path: string): string {
  const index = path.lastIndexOf('/');
  return index < 0 ? path : path.slice(index + 1);
}

export function pathDirname(path: string): string {
  return dirname(path);
}

export function stripQmdExtension(value: string): string {
  return value.replace(/\.qmd$/i, '');
}

export function ensureQmdPath(path: string): string {
  const normalized = normalizeProjectPath(path);
  return normalized.toLowerCase().endsWith('.qmd')
    ? normalized
    : `${normalized}.qmd`;
}

export function replaceIncludePath(
  content: string,
  fromPath: string,
  toPath: string
): string {
  return content.replace(
    /^([ \t]*\{\{<[ \t]*include[ \t]+["']?)([^"'\s>]+)(["']?[ \t]*>\}\}[ \t]*)$/gm,
    (full, prefix, includePath, suffix) => {
      const normalized = normalizeProjectPath(String(includePath));
      return normalized === fromPath ? `${prefix}${toPath}${suffix}` : full;
    }
  );
}

export function removeIncludePath(content: string, path: string): string {
  return content.replace(
    /^[ \t]*\{\{<[ \t]*include[ \t]+["']?([^"'\s>]+)["']?[ \t]*>\}\}[ \t]*\n?/gm,
    (full, includePath) =>
      normalizeProjectPath(String(includePath)) === path ? '' : full
  );
}

export function appendIncludePath(content: string, path: string): string {
  const line = `{{< include ${path} >}}`;
  const trimmed = content.trimEnd();
  return `${trimmed}\n\n${line}\n`;
}
