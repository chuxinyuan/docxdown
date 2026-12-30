<script setup lang="ts">
import { computed } from 'vue';

import { pathBasename } from '../core/project';
import type { MainTab } from '../stores/workspace';

const props = defineProps<{
  tabs: MainTab[];
  activeTabId: string;
}>();

const emit = defineEmits<{
  select: [id: string];
  close: [id: string];
}>();

function tabTitle(tab: MainTab): string {
  if (tab.kind === 'chat') return 'AI 对话';
  return pathBasename(tab.path);
}

function tabTooltip(tab: MainTab): string {
  return tab.kind === 'chat' ? 'AI 对话' : tab.path;
}

const sortedTabs = computed(() => props.tabs);
</script>

<template>
  <div class="tabs-bar" role="tablist" aria-label="打开的标签页">
    <div class="tabs-scroll">
      <div
        v-for="tab in sortedTabs"
        :key="tab.id"
        class="editor-tab"
        :class="{
          'is-active': tab.id === activeTabId,
          'is-chat': tab.kind === 'chat',
        }"
        role="tab"
        :aria-selected="tab.id === activeTabId"
        :title="tabTooltip(tab)"
        @click="emit('select', tab.id)"
        @auxclick.middle.prevent="emit('close', tab.id)"
      >
        <span class="editor-tab-icon" aria-hidden="true">
          {{ tab.kind === 'chat' ? '✦' : '▤' }}
        </span>
        <span class="editor-tab-label">{{ tabTitle(tab) }}</span>
        <button
          type="button"
          class="editor-tab-close"
          :aria-label="`关闭 ${tabTitle(tab)}`"
          title="关闭"
          @click.stop="emit('close', tab.id)"
        >
          ×
        </button>
      </div>
    </div>
  </div>
</template>
