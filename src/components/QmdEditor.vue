<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Compartment, EditorState } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import {
  HighlightStyle,
  syntaxHighlighting,
} from '@codemirror/language';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { markdown } from '@codemirror/lang-markdown';
import { yaml } from '@codemirror/lang-yaml';
import { tags } from '@lezer/highlight';

const props = defineProps<{
  modelValue: string;
  filename?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'cursor-line': [line: number];
  'scroll-line': [line: number];
}>();

const host = ref<HTMLElement | null>(null);
let view: EditorView | null = null;
let scrollFrame = 0;
let removeScrollListener: (() => void) | null = null;
const languageCompartment = new Compartment();

function emitCursorLine(state: EditorState) {
  const line = state.doc.lineAt(state.selection.main.head).number;
  emit('cursor-line', line);
}

function languageExtension(filename?: string) {
  return /\.ya?ml$/i.test(String(filename || '')) ? yaml() : markdown();
}

const editorHighlight = HighlightStyle.define([
  { tag: [tags.heading, tags.heading1, tags.heading2, tags.heading3], fontWeight: '700', color: '#0451a5' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.link, color: '#0451a5', textDecoration: 'underline' },
  { tag: tags.url, color: '#0451a5' },
  { tag: tags.monospace, color: '#a31515' },
  { tag: tags.quote, color: '#57606a', fontStyle: 'italic' },
  { tag: [tags.meta, tags.processingInstruction, tags.comment], color: '#6a737d' },
  { tag: [tags.keyword, tags.contentSeparator], color: '#d73a49' },
  { tag: [tags.string, tags.attributeValue], color: '#032f62' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: '#005cc5' },
  { tag: [tags.propertyName, tags.attributeName], color: '#005cc5' },
  { tag: tags.tagName, color: '#22863a' },
]);

interface DecorationRange {
  from: number;
  to: number;
  deco: Decoration;
}

function buildQmdDecorations(view: EditorView): DecorationSet {
  const ranges: DecorationRange[] = [];
  const doc = view.state.doc;

  // YAML frontmatter
  if (doc.lines > 0 && doc.line(1).text.trim() === '---') {
    let endLine = 0;
    for (let index = 2; index <= doc.lines; index += 1) {
      if (/^---\s*$/.test(doc.line(index).text)) {
        endLine = index;
        break;
      }
    }
    if (endLine > 0) {
      for (let index = 1; index <= endLine; index += 1) {
        const line = doc.line(index);
        ranges.push({
          from: line.from,
          to: line.from,
          deco: Decoration.line({ class: 'cm-qmd-frontmatter' }),
        });
      }
    }
  }

  const addMatches = (
    regex: RegExp,
    className: string
  ) => {
    for (const visible of view.visibleRanges) {
      const text = doc.sliceString(visible.from, visible.to);
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        if (!match[0].length) {
          regex.lastIndex += 1;
          continue;
        }
        const from = visible.from + match.index;
        const to = from + match[0].length;
        ranges.push({
          from,
          to,
          deco: Decoration.mark({ class: className }),
        });
      }
    }
  };

  addMatches(/\{\{<[\s\S]*?>\}\}/g, 'cm-qmd-include');
  addMatches(/^\s*#\|.*$/gm, 'cm-qmd-chunk-option');
  addMatches(
    /\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g,
    'cm-qmd-math'
  );
  addMatches(
    /\[[^\]\n]*@[^\]\n]+\]|(?<![A-Za-z0-9_])@(?:fig|tbl|eq|sec|thm|lem|def)-[\w-]+/g,
    'cm-qmd-citation'
  );

  // 去除重复/重叠装饰并排序
  const deduped: DecorationRange[] = [];
  const seen = new Set<string>();
  for (const item of ranges) {
    const key = `${item.from}:${item.to}:${item.deco.spec.class || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  deduped.sort((a, b) => a.from - b.from || a.to - b.to);
  const nonOverlapping: DecorationRange[] = [];
  let lastEnd = -1;
  for (const item of deduped) {
    if (item.from < 0 || item.to < item.from) continue;
    if (item.from === item.to) {
      nonOverlapping.push(item);
      continue;
    }
    if (item.from < lastEnd) continue;
    nonOverlapping.push(item);
    lastEnd = item.to;
  }
  return Decoration.set(
    nonOverlapping.map((item) => item.deco.range(item.from, item.to)),
    true
  );
}

const qmdHighlightPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildQmdDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildQmdDecorations(update.view);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  }
);

const theme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '14px',
    backgroundColor: '#ffffff',
    color: '#1f2328',
  },
  '.cm-scroller': {
    fontFamily:
      "Consolas, 'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'SFMono-Regular', monospace",
    lineHeight: '1.55',
    padding: '8px 0',
  },
  '.cm-content': {
    caretColor: '#000000',
  },
  '.cm-cursor': {
    borderLeftColor: '#000000',
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: '#add6ff',
  },
  '.cm-gutters': {
    backgroundColor: '#ffffff',
    color: '#237893',
    borderRight: 'none',
    paddingRight: '6px',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    minWidth: '42px',
    padding: '0 10px 0 12px',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
  },
  '.cm-activeLine': {
    backgroundColor: '#f5f5f5',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#f5f5f5',
    color: '#0b216f',
  },
  '.cm-line': {
    padding: '0 12px 0 8px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-qmd-frontmatter': {
    color: '#0451a5',
    backgroundColor: '#f8fafc',
  },
  '.cm-qmd-include': {
    color: '#8250df',
    backgroundColor: 'rgba(130, 80, 223, 0.08)',
    borderRadius: '3px',
  },
  '.cm-qmd-chunk-option': {
    color: '#6a737d',
    fontStyle: 'italic',
  },
  '.cm-qmd-math': {
    color: '#b45309',
  },
  '.cm-qmd-citation': {
    color: '#0f766e',
    backgroundColor: 'rgba(15, 118, 110, 0.08)',
    borderRadius: '3px',
  },
});

onMounted(() => {
  if (!host.value) return;
  view = new EditorView({
    parent: host.value,
    state: EditorState.create({
      doc: props.modelValue,
      extensions: [
        lineNumbers(),
        history(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
        languageCompartment.of(languageExtension(props.filename)),
        syntaxHighlighting(editorHighlight, { fallback: true }),
        qmdHighlightPlugin,
        EditorView.lineWrapping,
        theme,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            emit('update:modelValue', update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            emitCursorLine(update.state);
          }
        }),
      ],
    }),
  });
  const onScroll = () => {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = 0;
      if (!view) return;
      const rect = view.scrollDOM.getBoundingClientRect();
      const pos = view.posAtCoords({
        x: rect.left + 12,
        y: rect.top + 8,
      });
      if (pos !== null) {
        emit('scroll-line', view.state.doc.lineAt(pos).number);
      }
    });
  };
  view.scrollDOM.addEventListener('scroll', onScroll, { passive: true });
  removeScrollListener = () =>
    view?.scrollDOM.removeEventListener('scroll', onScroll);
});

watch(
  () => props.modelValue,
  (value) => {
    if (!view) return;
    if (value !== view.state.doc.toString()) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
      });
    }
  }
);

watch(
  () => props.filename,
  () => {
    if (view) emitCursorLine(view.state);
  }
);

watch(
  () => props.filename,
  (filename) => {
    if (!view) return;
    view.dispatch({
      effects: languageCompartment.reconfigure(languageExtension(filename)),
    });
  }
);

onBeforeUnmount(() => {
  window.cancelAnimationFrame(scrollFrame);
  removeScrollListener?.();
  removeScrollListener = null;
  view?.destroy();
  view = null;
});
</script>

<template>
  <div ref="host" class="editor-host" />
</template>
