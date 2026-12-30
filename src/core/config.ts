import * as yaml from 'js-yaml';
import { z } from 'zod';

export const KNOWN_CONFIG_KEYS = [
  'author-zh',
  'author-en',
  'student-id',
  'blind-id',
  'thesis-name',
  'header-text',
  'title-zh',
  'title-en',
  'school',
  'first-major',
  'major-zh',
  'major-en',
  'direction',
  'supervisor-zh',
  'supervisor-en',
  'degree-type',
  'year',
  'month',
  'system',
  'blind',
  'preview',
  'first-line-indent',
  'always-start-odd',
  'clean-declaration',
  'outline-depth',
  'word-count',
  'achievement-outlined',
  'supplements',
  'use-latexref',
  'latexref-prefixes',
  'codly-args',
  'logo',
  'wordmark',
  'override-bib',
  'bib-file',
  'bib-style',
  'bib-version',
  'bib-cn-first',
  'bib-pinyin-override',
] as const;

const knownKeys = new Set<string>(KNOWN_CONFIG_KEYS);

const textField = z.string().optional();
const numberish = z.union([z.number(), z.string()]).optional();

export const configSchema = z.object({
  'author-zh': textField,
  'author-en': textField,
  'student-id': z.union([z.string(), z.number()]).optional(),
  'blind-id': z.union([z.string(), z.number()]).optional(),
  'thesis-name': textField,
  'header-text': textField,
  'title-zh': textField,
  'title-en': textField,
  school: textField,
  'first-major': textField,
  'major-zh': textField,
  'major-en': textField,
  direction: textField,
  'supervisor-zh': textField,
  'supervisor-en': textField,
  'degree-type': z.enum(['academic', 'professional']).optional(),
  year: numberish,
  month: numberish,
  system: z.enum(['windows', 'macos', 'linux']).optional(),
  blind: z.boolean().optional(),
  preview: z.boolean().optional(),
  'first-line-indent': z.union([z.string(), z.number()]).optional(),
  'always-start-odd': z.boolean().optional(),
  'clean-declaration': z.boolean().optional(),
  'outline-depth': z.number().int().min(1).max(6).optional(),
  'word-count': z.boolean().optional(),
  'achievement-outlined': z.boolean().optional(),
  supplements: z.record(z.string(), z.unknown()).optional(),
  'use-latexref': z.boolean().optional(),
  'latexref-prefixes': z.array(z.string()).optional(),
  'codly-args': z.record(z.string(), z.unknown()).optional(),
  logo: z.string().optional(),
  wordmark: z.string().optional(),
  'override-bib': z.boolean().optional(),
  'bib-file': z.string().optional(),
  'bib-style': z.enum(['numeric', 'author-date']).optional(),
  'bib-version': z.union([z.string(), z.number()]).optional(),
  'bib-cn-first': z.boolean().optional(),
  'bib-pinyin-override': z.record(z.string(), z.unknown()).optional(),
});

export type ThesisConfig = z.infer<typeof configSchema>;

export const DEFAULT_CONFIG: ThesisConfig = {
  'title-zh': '',
  'title-en': '',
  'author-zh': '',
  'author-en': '',
  'thesis-name': '学位论文',
  'degree-type': 'academic',
  system: 'windows',
  blind: false,
  preview: true,
  'first-line-indent': '2em',
  'always-start-odd': true,
  'clean-declaration': false,
  'outline-depth': 3,
  'word-count': false,
  'achievement-outlined': true,
  'bib-style': 'numeric',
  'bib-version': '2025',
  'bib-cn-first': true,
};

export interface ConfigParseResult {
  config: ThesisConfig;
  warnings: string[];
}

function formatIssues(issues: z.ZodIssue[]): string {
  return issues
    .map((issue) => {
      const path = issue.path.length ? issue.path.join('.') : '配置';
      return `${path}：${issue.message}`;
    })
    .join('；');
}

export function parseConfigObject(
  raw: unknown,
  sourceLabel = '配置文件'
): ConfigParseResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${sourceLabel}内容必须是 YAML 或 JSON 对象`);
  }
  const record = raw as Record<string, unknown>;
  const warnings: string[] = [];
  for (const key of Object.keys(record)) {
    if (!knownKeys.has(key)) {
      warnings.push(`未识别的配置项：${key}`);
    }
  }
  const parsed = configSchema.safeParse(record);
  if (!parsed.success) {
    throw new Error(`${sourceLabel}校验失败：${formatIssues(parsed.error.issues)}`);
  }
  return { config: parsed.data, warnings };
}

export function parseConfigText(text: string, filename = ''): ConfigParseResult {
  const source = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!source) throw new Error('配置文件为空');
  let raw: unknown;
  try {
    const isJson =
      filename.toLowerCase().endsWith('.json') || source.startsWith('{');
    raw = isJson ? JSON.parse(source) : yaml.load(source);
  } catch (error) {
    throw new Error(
      `配置文件解析失败：${error instanceof Error ? error.message : String(error)}`
    );
  }
  return parseConfigObject(raw, '配置文件');
}

const FRONTMATTER_ALIASES: Record<string, keyof ThesisConfig> = {
  title: 'title-zh',
  author: 'author-zh',
  school: 'school',
  year: 'year',
  month: 'month',
  blind: 'blind',
  system: 'system',
  'thesis-name': 'thesis-name',
};

export function configFromFrontmatter(
  frontmatter: Record<string, unknown> | null | undefined
): ConfigParseResult {
  if (!frontmatter || typeof frontmatter !== 'object') {
    return { config: {}, warnings: [] };
  }
  const picked: Record<string, unknown> = {};
  for (const key of KNOWN_CONFIG_KEYS) {
    if (Object.prototype.hasOwnProperty.call(frontmatter, key)) {
      picked[key] = frontmatter[key];
    }
  }
  for (const [alias, target] of Object.entries(FRONTMATTER_ALIASES)) {
    if (
      !Object.prototype.hasOwnProperty.call(picked, target) &&
      Object.prototype.hasOwnProperty.call(frontmatter, alias)
    ) {
      picked[target] = frontmatter[alias];
    }
  }
  if (Object.keys(picked).length === 0) {
    return { config: {}, warnings: [] };
  }
  return parseConfigObject(picked, 'qmd frontmatter 配置');
}

export function mergeConfigs(
  ...layers: Array<ThesisConfig | Record<string, unknown> | undefined>
): ThesisConfig {
  const result: Record<string, unknown> = { ...DEFAULT_CONFIG };
  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value !== undefined && value !== null && value !== '') {
        result[key] = value;
      }
    }
  }
  const parsed = configSchema.safeParse(result);
  if (!parsed.success) {
    throw new Error(`配置合并校验失败：${formatIssues(parsed.error.issues)}`);
  }
  return parsed.data;
}

export function configTitle(config: ThesisConfig): string {
  return String(config['title-zh'] || config['title-en'] || '未命名论文');
}

export function dumpConfigYaml(config: ThesisConfig | Record<string, unknown>): string {
  return yaml.dump(config, {
    lineWidth: 120,
    noRefs: true,
  });
}
