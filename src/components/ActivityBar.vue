<script setup lang="ts">
import type { ActivityView } from '../stores/workspace';

defineProps<{
  activeActivity: ActivityView;
  sidebarCollapsed: boolean;
  chatActive: boolean;
  previewVisible: boolean;
  exporting: boolean;
}>();

const emit = defineEmits<{
  select: [view: ActivityView];
  openChat: [];
  togglePreview: [];
  export: [];
  login: [];
}>();

const items: Array<{ id: ActivityView; label: string }> = [
  { id: 'explorer', label: '资源管理器' },
  { id: 'outline', label: '大纲' },
  { id: 'config', label: '配置' },
];
</script>

<template>
  <nav class="activity-bar" aria-label="活动栏">
    <div class="activity-top">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="activity-item"
        :class="{
          'is-active':
            activeActivity === item.id && !sidebarCollapsed,
        }"
        :title="item.label"
        :aria-label="item.label"
        :aria-pressed="activeActivity === item.id && !sidebarCollapsed"
        @click="emit('select', item.id)"
      >
        <svg
          v-if="item.id === 'explorer'"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6.5h6l1.6 2H20v9.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5z" />
        </svg>
        <svg
          v-else-if="item.id === 'outline'"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6h16M7 12h13M10 18h10" />
        </svg>
        <svg
          v-else
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="17" r="2" />
        </svg>
      </button>
      <button
        type="button"
        class="activity-item activity-chat"
        :class="{ 'is-active': chatActive }"
        title="AI 对话"
        aria-label="AI 对话"
        :aria-pressed="chatActive"
        @click="emit('openChat')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 5.5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9.5L5.5 20v-3.5H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />
          <path d="M8 10h8M8 13.5h5" />
        </svg>
      </button>
      <button
        type="button"
        class="activity-item activity-preview"
        :class="{ 'is-active': previewVisible }"
        title="论文预览"
        aria-label="论文预览"
        :aria-pressed="previewVisible"
        @click="emit('togglePreview')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
      </button>
      <span class="activity-divider" aria-hidden="true"></span>
      <button
        type="button"
        class="activity-item activity-export"
        :disabled="exporting"
        title="导出 DOCX"
        aria-label="导出 DOCX"
        @click="emit('export')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 4v10" />
          <path d="M7.5 9.5 12 14l4.5-4.5" />
          <path d="M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15" />
        </svg>
      </button>
      <a
        class="activity-item"
        href="https://github.com/chuxinyuan/docxdown"
        target="_blank"
        rel="noopener"
        title="GitHub 仓库"
        aria-label="GitHub 仓库"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.1-1.47-1.1-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.88 1.52 2.34 1.08 2.91.82.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.03A9.5 9.5 0 0 1 12 6.84a9.5 9.5 0 0 1 2.5.34c1.9-1.3 2.74-1.03 2.74-1.03.55 1.37.2 2.39.1 2.64.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
        </svg>
      </a>
    </div>
    <div class="activity-spacer" />
    <div class="activity-bottom">
      <button
        type="button"
        class="activity-avatar"
        title="登录 / 账号"
        aria-label="登录 / 账号"
        @click="emit('login')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="8.5" r="3.2" />
          <path d="M5.5 19.5c.8-3 3.3-4.8 6.5-4.8s5.7 1.8 6.5 4.8" />
        </svg>
      </button>
    </div>
  </nav>
</template>
