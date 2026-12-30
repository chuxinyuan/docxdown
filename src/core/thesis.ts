import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import type { Root } from 'mdast';
import { visit } from 'unist-util-visit';

import {
  configFromFrontmatter,
  configTitle,
  mergeConfigs,
  type ThesisConfig,
} from './config';
import { parseQmd } from './qmd';

export interface ThesisModel {
  frontmatter: Record<string, unknown>;
  body: string;
  config: ThesisConfig;
  ast: Root;
  warnings: string[];
}

const astParser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

const SOURCE_LINE_BLOCK_TYPES = new Set([
  'heading',
  'paragraph',
  'table',
  'code',
  'blockquote',
  'list',
  'thematicBreak',
  'math',
  'html',
]);

function remarkSourceLines() {
  return (tree: Root) => {
    visit(tree, (node) => {
      if (!SOURCE_LINE_BLOCK_TYPES.has(node.type)) return;
      const line = node.position?.start?.line;
      if (!line) return;
      const data = (node.data || {}) as Record<string, unknown>;
      const props = (data.hProperties || {}) as Record<string, unknown>;
      node.data = {
        ...data,
        hProperties: {
          ...props,
          dataSourceLine: String(line),
        },
      } as typeof node.data;
    });
  };
}

const previewProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkSourceLines)
  .use(remarkRehype)
  .use(rehypeKatex)
  .use(rehypeStringify);

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildThesisModel(
  qmdSource: string,
  importedConfig: ThesisConfig | Record<string, unknown> = {}
): ThesisModel {
  const parsed = parseQmd(qmdSource);
  const frontResult = configFromFrontmatter(parsed.frontmatter);
  const warnings = [
    ...parsed.warnings,
    ...frontResult.warnings,
  ];
  let config: ThesisConfig;
  try {
    config = mergeConfigs(
      importedConfig as Record<string, unknown>,
      frontResult.config
    );
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : String(error));
    config = mergeConfigs(importedConfig as Record<string, unknown>);
  }
  const ast = astParser.parse(parsed.body) as Root;
  return {
    frontmatter: parsed.frontmatter,
    body: parsed.body,
    config,
    ast,
    warnings,
  };
}

function renderCoverHtml(config: ThesisConfig): string {
  const titleZh = String(config['title-zh'] || '').trim();
  const titleEn = String(config['title-en'] || '').trim();
  const authorZh = String(config['author-zh'] || '').trim();
  const authorEn = String(config['author-en'] || '').trim();
  const hasCover =
    Boolean(titleZh || titleEn) ||
    Boolean(authorZh || authorEn) ||
    Boolean(config.school);
  if (!hasCover) return '';
  const blind = Boolean(config.blind);
  const lines: string[] = [];
  const school = blind ? '' : String(config.school || config['thesis-name'] || '').trim();
  if (school) {
    lines.push(`<div class="cover-school">${escapeHtml(school)}</div>`);
  }
  if (titleZh) {
    lines.push(`<h1 class="cover-title">${escapeHtml(titleZh)}</h1>`);
  }
  if (titleEn) {
    lines.push(`<p class="cover-title-en">${escapeHtml(titleEn)}</p>`);
  }
  const rows: string[] = [];
  if (!blind && authorZh) {
    rows.push(
      `<div class="cover-row"><span>作者：</span><strong>${escapeHtml(authorZh)}</strong></div>`
    );
  }
  if (!blind && config['student-id']) {
    rows.push(
      `<div class="cover-row"><span>学号：</span><strong>${escapeHtml(config['student-id'])}</strong></div>`
    );
  }
  if (config['major-zh']) {
    rows.push(
      `<div class="cover-row"><span>专业：</span><strong>${escapeHtml(config['major-zh'])}</strong></div>`
    );
  }
  if (config['supervisor-zh']) {
    rows.push(
      `<div class="cover-row"><span>导师：</span><strong>${escapeHtml(config['supervisor-zh'])}</strong></div>`
    );
  }
  if (config.year || config.month) {
    const date = [
      config.year ? `${config.year}年` : '',
      config.month ? `${config.month}月` : '',
    ]
      .filter(Boolean)
      .join('');
    rows.push(
      `<div class="cover-row"><span>时间：</span><strong>${escapeHtml(date)}</strong></div>`
    );
  }
  if (blind && config['blind-id']) {
    rows.push(
      `<div class="cover-row"><span>盲审编号：</span><strong>${escapeHtml(config['blind-id'])}</strong></div>`
    );
  }
  return `<section class="thesis-page cover-page" data-title="${escapeHtml(
    configTitle(config)
  )}">
  ${lines.join('\n  ')}
  <div class="cover-meta">${rows.join('\n')}</div>
</section>`;
}

export async function renderPreviewHtml(model: ThesisModel): Promise<string> {
  const bodyHtml = String(await previewProcessor.process(model.body));
  const cover = renderCoverHtml(model.config);
  const blindClass = model.config.blind ? ' is-blind' : '';
  return `${cover}
<section class="thesis-page content-page${blindClass}">
  ${bodyHtml}
</section>`;
}

export async function renderQmdPreview(
  qmdSource: string,
  importedConfig: ThesisConfig | Record<string, unknown> = {}
): Promise<{ html: string; model: ThesisModel }> {
  const model = buildThesisModel(qmdSource, importedConfig);
  const html = await renderPreviewHtml(model);
  return { html, model };
}

export { escapeHtml };
