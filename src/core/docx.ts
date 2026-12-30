import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

import { configTitle, type ThesisConfig } from './config';
import { buildThesisModel, type ThesisModel } from './thesis';

type MdNode = {
  type: string;
  children?: MdNode[];
  value?: string;
  depth?: number;
  lang?: string;
  ordered?: boolean;
  start?: number;
  url?: string;
  alt?: string;
  [key: string]: unknown;
};

const FONT_BODY = '宋体';
const FONT_HEADING = '黑体';
const FONT_EN = 'Times New Roman';

function bodyRun(text: string, options: Record<string, unknown> = {}): TextRun {
  return new TextRun({
    text,
    font: { ascii: FONT_EN, hAnsi: FONT_EN, eastAsia: FONT_BODY },
    size: 24,
    ...options,
  });
}

function inlineRuns(node: MdNode, style: Record<string, unknown> = {}): TextRun[] {
  switch (node.type) {
    case 'text':
      return [new TextRun({ text: node.value || '', ...style })];
    case 'inlineCode':
      return [
        new TextRun({
          text: node.value || '',
          font: 'Consolas',
          ...style,
        }),
      ];
    case 'inlineMath':
      return [new TextRun({ text: `$${node.value || ''}$`, ...style })];
    case 'strong':
      return (node.children || []).flatMap((child) =>
        inlineRuns(child, { ...style, bold: true })
      );
    case 'emphasis':
      return (node.children || []).flatMap((child) =>
        inlineRuns(child, { ...style, italics: true })
      );
    case 'delete':
      return (node.children || []).flatMap((child) =>
        inlineRuns(child, { ...style, strike: true })
      );
    case 'link': {
      const label = (node.children || [])
        .flatMap((child) => inlineRuns(child, style))
        .map((run) => run)
        .length
        ? (node.children || []).flatMap((child) =>
            inlineRuns(child, { ...style, color: '0563C1', underline: {} })
          )
        : [new TextRun({ text: node.url || '', ...style })];
      return label;
    }
    case 'break':
      return [new TextRun({ break: 1 })];
    case 'image':
      return [
        new TextRun({
          text: `[图片：${node.alt || node.url || ''}]`,
          ...style,
        }),
      ];
    case 'footnoteReference':
      return [new TextRun({ text: `[${node.identifier || ''}]`, ...style })];
    default:
      if (node.children?.length) {
        return node.children.flatMap((child) => inlineRuns(child, style));
      }
      if (node.value) {
        return [new TextRun({ text: String(node.value), ...style })];
      }
      return [];
  }
}

function headingLevel(depth = 1) {
  const levels = [
    HeadingLevel.HEADING_1,
    HeadingLevel.HEADING_2,
    HeadingLevel.HEADING_3,
    HeadingLevel.HEADING_4,
    HeadingLevel.HEADING_5,
    HeadingLevel.HEADING_6,
  ];
  return levels[Math.min(Math.max(depth - 1, 0), levels.length - 1)];
}

function listToParagraphs(node: MdNode, indent = 0): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  const ordered = Boolean(node.ordered);
  (node.children || []).forEach((item, index) => {
    const marker = ordered ? `${index + 1}. ` : '• ';
    const runs: TextRun[] = [new TextRun({ text: marker })];
    for (const child of item.children || []) {
      if (child.type === 'paragraph') {
        runs.push(...inlineRuns(child));
      } else if (child.type === 'list') {
        paragraphs.push(...listToParagraphs(child, indent + 1));
      } else {
        runs.push(...inlineRuns(child));
      }
    }
    if (runs.length > 1) {
      paragraphs.push(
        new Paragraph({
          children: runs,
          indent: { left: 480 + indent * 360, hanging: 240 },
          spacing: { line: 360 },
        })
      );
    }
  });
  return paragraphs;
}

function tableToDocx(node: MdNode): Table {
  const rows = (node.children || []).map((row, rowIndex) => {
    const cells = (row.children || []).map((cell) => {
      const runs = (cell.children || []).flatMap((child) =>
        inlineRuns(child, rowIndex === 0 ? { bold: true } : {})
      );
      return new TableCell({
        width: { size: Math.floor(100 / Math.max(1, (row.children || []).length)), type: WidthType.PERCENTAGE },
        children: [
          new Paragraph({
            children: runs.length ? runs : [bodyRun('')],
            alignment: AlignmentType.CENTER,
          }),
        ],
      });
    });
    return new TableRow({ children: cells });
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
      bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: '000000' },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    },
  });
}

function astToBodyChildren(children: MdNode[]): Array<Paragraph | Table> {
  const result: Array<Paragraph | Table> = [];
  for (const node of children) {
    switch (node.type) {
      case 'heading':
        result.push(
          new Paragraph({
            heading: headingLevel(node.depth || 1),
            children: inlineRuns(node),
          })
        );
        break;
      case 'paragraph':
        result.push(
          new Paragraph({
            children: inlineRuns(node),
            indent: { firstLine: 480 },
            spacing: { line: 360 },
          })
        );
        break;
      case 'list':
        result.push(...listToParagraphs(node));
        break;
      case 'code':
        result.push(
          new Paragraph({
            children: [
              new TextRun({
                text: node.value || '',
                font: 'Consolas',
                size: 20,
              }),
            ],
            spacing: { line: 300 },
          })
        );
        break;
      case 'blockquote':
        result.push(
          ...(node.children || []).map(
            (child) =>
              new Paragraph({
                children: inlineRuns(child),
                indent: { left: 720 },
                spacing: { line: 360 },
              })
          )
        );
        break;
      case 'math':
        result.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [bodyRun(node.value || '')],
            spacing: { before: 120, after: 120 },
          })
        );
        break;
      case 'table':
        result.push(tableToDocx(node));
        break;
      case 'thematicBreak':
        break;
      default:
        if (node.children?.length) {
          result.push(...astToBodyChildren(node.children));
        }
    }
  }
  return result;
}

function coverParagraphs(config: ThesisConfig): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  const blind = Boolean(config.blind);
  const title = configTitle(config);
  const school = blind ? '' : String(config.school || '').trim();
  if (school) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 1200, after: 600 },
        children: [
          new TextRun({
            text: school,
            font: { ascii: FONT_EN, hAnsi: FONT_EN, eastAsia: FONT_HEADING },
            size: 36,
            bold: true,
          }),
        ],
      })
    );
  }
  paragraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 1200, after: 400 },
      children: [
        new TextRun({
          text: title,
          font: { ascii: FONT_EN, hAnsi: FONT_EN, eastAsia: FONT_HEADING },
          size: 44,
          bold: true,
        }),
      ],
    })
  );
  if (config['title-en']) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 800 },
        children: [
          new TextRun({
            text: String(config['title-en']),
            font: { ascii: FONT_EN, hAnsi: FONT_EN },
            size: 28,
            bold: true,
          }),
        ],
      })
    );
  }
  const meta: Array<[string, unknown]> = [];
  if (!blind && config['author-zh']) meta.push(['作者', config['author-zh']]);
  if (!blind && config['student-id']) meta.push(['学号', config['student-id']]);
  if (config['major-zh']) meta.push(['专业', config['major-zh']]);
  if (config['supervisor-zh']) meta.push(['导师', config['supervisor-zh']]);
  if (config.year || config.month) {
    meta.push([
      '时间',
      `${config.year || ''}${config.year ? '年' : ''}${config.month || ''}${config.month ? '月' : ''}`,
    ]);
  }
  if (blind && config['blind-id']) meta.push(['盲审编号', config['blind-id']]);
  for (const [label, value] of meta) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: `${label}：${String(value)}`,
            font: { ascii: FONT_EN, hAnsi: FONT_EN, eastAsia: FONT_BODY },
            size: 28,
          }),
        ],
      })
    );
  }
  paragraphs.push(new Paragraph({ children: [new PageBreak()] }));
  return paragraphs;
}

export function createDocxDocument(model: ThesisModel): Document {
  const config = model.config;
  const bodyChildren = astToBodyChildren(
    (model.ast as unknown as MdNode).children || []
  );
  const hasCover =
    Boolean(config['title-zh'] || config['title-en']) ||
    Boolean(config['author-zh']) ||
    Boolean(config.school);
  const children: Array<Paragraph | Table> = [
    ...(hasCover ? coverParagraphs(config) : []),
    ...bodyChildren,
  ];
  const blind = Boolean(config.blind);
  return new Document({
    creator: 'DOCXDOWN',
    title: configTitle(config),
    description: 'Generated by DOCXDOWN',
    styles: {
      default: {
        document: {
          run: {
            font: {
              ascii: FONT_EN,
              hAnsi: FONT_EN,
              eastAsia: FONT_BODY,
            },
            size: 24,
          },
          paragraph: {
            spacing: { line: 360 },
          },
        },
      },
      paragraphStyles: [
        {
          id: 'Heading1',
          name: 'Heading 1',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: {
            font: {
              ascii: FONT_EN,
              hAnsi: FONT_EN,
              eastAsia: FONT_HEADING,
            },
            size: 32,
            bold: true,
          },
          paragraph: {
            alignment: AlignmentType.CENTER,
            spacing: { before: 360, after: 240 },
          },
        },
        {
          id: 'Heading2',
          name: 'Heading 2',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: {
            font: {
              ascii: FONT_EN,
              hAnsi: FONT_EN,
              eastAsia: FONT_HEADING,
            },
            size: 28,
            bold: true,
          },
          paragraph: { spacing: { before: 240, after: 160 } },
        },
        {
          id: 'Heading3',
          name: 'Heading 3',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: {
            font: {
              ascii: FONT_EN,
              hAnsi: FONT_EN,
              eastAsia: FONT_BODY,
            },
            size: 24,
            bold: true,
          },
          paragraph: { spacing: { before: 180, after: 120 } },
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1440, right: 1701, bottom: 1440, left: 1701 },
          },
        },
        children,
        footers: blind
          ? undefined
          : {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        children: [PageNumber.CURRENT],
                        font: { ascii: FONT_EN, hAnsi: FONT_EN },
                        size: 20,
                      }),
                    ],
                  }),
                ],
              }),
            },
      },
    ],
  });
}

export async function generateDocxBlob(
  qmdSource: string,
  importedConfig: Record<string, unknown> = {}
): Promise<Blob> {
  const model = buildThesisModel(qmdSource, importedConfig);
  const document = createDocxDocument(model);
  return Packer.toBlob(document);
}
