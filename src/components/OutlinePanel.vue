<script setup lang="ts">
import { computed } from 'vue';
import type { Root } from 'mdast';

import type { ThesisConfig } from '../core/config';
import { buildThesisModel } from '../core/thesis';

interface OutlineItem {
  depth: number;
  text: string;
}

type LooseNode = {
  type: string;
  depth?: number;
  value?: string;
  children?: LooseNode[];
};

function nodeText(node: LooseNode): string {
  if (node.type === 'text' || node.type === 'inlineCode') {
    return String(node.value || '');
  }
  return (node.children || []).map(nodeText).join('');
}

const props = defineProps<{
  source: string;
  config: ThesisConfig;
}>();

const headings = computed<OutlineItem[]>(() => {
  try {
    const model = buildThesisModel(props.source, props.config);
    const result: OutlineItem[] = [];
    const visit = (node: LooseNode) => {
      if (node.type === 'heading') {
        const text = nodeText(node).trim();
        if (text) result.push({ depth: node.depth || 1, text });
        return;
      }
      (node.children || []).forEach(visit);
    };
    visit(model.ast as unknown as LooseNode);
    return result;
  } catch {
    return [];
  }
});
</script>

<template>
  <div class="sidebar-panel">
    <div class="sidebar-panel-head">
      <span>论文大纲</span>
      <span class="sidebar-panel-count">{{ headings.length }} 项</span>
    </div>
    <div class="sidebar-panel-body">
      <div v-if="!headings.length" class="sidebar-empty">
        合并后的论文中暂无标题
      </div>
      <div
        v-for="(item, index) in headings"
        :key="`${index}-${item.text}`"
        class="outline-item"
        :style="{ paddingLeft: `${10 + (item.depth - 1) * 14}px` }"
      >
        {{ item.text }}
      </div>
    </div>
  </div>
</template>
