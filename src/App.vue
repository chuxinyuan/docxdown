<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import ActivityBar from './components/ActivityBar.vue';
import AiChatPanel from './components/AiChatPanel.vue';
import ConfigPanel from './components/ConfigPanel.vue';
import FileExplorer from './components/FileExplorer.vue';
import MainTabs from './components/MainTabs.vue';
import OutlinePanel from './components/OutlinePanel.vue';
import QmdEditor from './components/QmdEditor.vue';
import ThesisPreview from './components/ThesisPreview.vue';
import { dumpConfigYaml, parseConfigText } from './core/config';
import { CONFIG_FILE, ROOT_QMD, pathBasename } from './core/project';
import { parseQmd } from './core/qmd';
import { useEditorStore } from './stores/editor';
import { useProjectStore } from './stores/project';
import {
  useWorkspaceStore,
  type ActivityView,
} from './stores/workspace';

const editorStore = useEditorStore();
const projectStore = useProjectStore();
const workspaceStore = useWorkspaceStore();

projectStore.hydrate();
workspaceStore.hydrate(projectStore.files.map((file) => file.path));
editorStore.hydrate();
if (workspaceStore.activeFilePath) {
  projectStore.setActive(workspaceStore.activeFilePath);
}

const qmdInput = ref<HTMLInputElement | null>(null);
const configInput = ref<HTMLInputElement | null>(null);
const sidebarEl = ref<HTMLElement | null>(null);
const mainEl = ref<HTMLElement | null>(null);
const docPaneEl = ref<HTMLElement | null>(null);
const previewScrollEl = ref<HTMLElement | null>(null);
const mobilePreviewOpen = ref(false);
const previewZoom = ref(100);
const resizing = ref<'sidebar' | 'preview' | null>(null);

const appStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    '--sidebar-width': `${workspaceStore.sidebarWidth}px`,
  };
  if (workspaceStore.previewWidth) {
    style['--preview-width'] = `${workspaceStore.previewWidth}px`;
  }
  return style;
});
const uiMessage = ref('');
const uiMessageKind = ref<'error' | 'info'>('info');
let previewTimer = 0;
let persistTimer = 0;

const combinedSource = computed(() => projectStore.resolvedSource.source);
const projectWarnings = computed(() => projectStore.resolvedSource.warnings);
const projectConfigResult = computed(() => {
  const file = projectStore.files.find((item) => item.path === CONFIG_FILE);
  if (!file || !file.content.trim()) {
    return {
      config: {} as Record<string, unknown>,
      warnings: [] as string[],
    };
  }
  try {
    const parsed = parseConfigText(file.content, CONFIG_FILE);
    return {
      config: parsed.config as Record<string, unknown>,
      warnings: parsed.warnings,
    };
  } catch (error) {
    return {
      config: {} as Record<string, unknown>,
      warnings: [error instanceof Error ? error.message : String(error)],
    };
  }
});

const activeTab = computed(() => workspaceStore.activeTab);
const activeFilePath = computed(() =>
  activeTab.value?.kind === 'file' ? activeTab.value.path : ''
);
const activeFile = computed(() => {
  const path = activeFilePath.value;
  if (!path) return null;
  return projectStore.files.find((file) => file.path === path) || null;
});
const activeFileContent = computed(() => activeFile.value?.content ?? '');
const chatActive = computed(() => activeTab.value?.kind === 'chat');

const notices = computed(() => {
  const list: Array<{ kind: 'error' | 'warning' | 'info'; text: string }> = [];
  if (uiMessage.value) {
    list.push({ kind: uiMessageKind.value, text: uiMessage.value });
  }
  if (editorStore.previewError) {
    list.push({ kind: 'error', text: editorStore.previewError });
  }
  if (editorStore.exportError) {
    list.push({
      kind: 'error',
      text: `导出失败：${editorStore.exportError}`,
    });
  }
  for (const warning of [
    ...projectWarnings.value,
    ...projectConfigResult.value.warnings,
    ...(editorStore.warnings || []),
    ...(editorStore.configWarnings || []),
  ]) {
    list.push({ kind: 'warning', text: warning });
  }
  return list;
});

function showMessage(text: string, kind: 'error' | 'info' = 'info') {
  uiMessage.value = text;
  uiMessageKind.value = kind;
  window.setTimeout(() => {
    if (uiMessage.value === text) uiMessage.value = '';
  }, 5000);
}

function schedulePreview() {
  window.clearTimeout(previewTimer);
  previewTimer = window.setTimeout(() => {
    refreshPreviewNow();
  }, 260);
}

function schedulePersist() {
  window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    projectStore.persist();
    workspaceStore.persist();
    editorStore.persist();
  }, 350);
}

function isMobileViewport() {
  return window.matchMedia('(max-width: 820px)').matches;
}

function startResize(kind: 'sidebar' | 'preview', event: PointerEvent) {
  if (isMobileViewport()) return;
  event.preventDefault();
  const startX = event.clientX;
  const startSidebarWidth =
    sidebarEl.value?.getBoundingClientRect().width ||
    workspaceStore.sidebarWidth;
  const startPreviewWidth =
    docPaneEl.value?.getBoundingClientRect().width ||
    workspaceStore.previewWidth ||
    520;
  const mainWidth = mainEl.value?.getBoundingClientRect().width || 1200;
  resizing.value = kind;
  document.body.classList.add('is-resizing');
  const onMove = (moveEvent: PointerEvent) => {
    const dx = moveEvent.clientX - startX;
    if (kind === 'sidebar') {
      const width = Math.min(420, Math.max(180, startSidebarWidth + dx));
      workspaceStore.sidebarWidth = Math.round(width);
    } else {
      const maxWidth = Math.min(1100, Math.max(300, mainWidth - 320));
      const width = Math.min(
        maxWidth,
        Math.max(260, startPreviewWidth - dx)
      );
      workspaceStore.previewWidth = Math.round(width);
    }
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    document.body.classList.remove('is-resizing');
    resizing.value = null;
    workspaceStore.persist();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function resetSidebarWidth() {
  workspaceStore.setSidebarWidth(260);
}

function resetPreviewWidth() {
  workspaceStore.setPreviewWidth(null);
}

function onLogin() {
  showMessage('账号登录功能即将支持');
}

function onQmdChange(value: string) {
  const path = activeFilePath.value;
  if (!path) return;
  projectStore.updateFileContent(path, value);
  schedulePreview();
  schedulePersist();
}

function syncPreviewToSourceLine(localLine: number, smooth = true) {
  const content = activeFileContent.value;
  const scroll = previewScrollEl.value;
  if (!content.trim() || !scroll || localLine < 1) return;
  const combined = combinedSource.value;
  const trimmed = content.trim();
  const trimmedIndex = content.indexOf(trimmed);
  const leadingBlankLines =
    trimmedIndex > 0
      ? (content.slice(0, trimmedIndex).match(/\n/g) || []).length
      : 0;
  const index = combined.indexOf(trimmed);
  if (index < 0) return;
  const combinedStartLine =
    (combined.slice(0, index).match(/\n/g) || []).length + 1;
  const combinedLine =
    combinedStartLine + Math.max(0, localLine - 1 - leadingBlankLines);
  let frontmatterOffset = 0;
  const parsedCombined = parseQmd(combined);
  if (parsedCombined.body !== combined) {
    const bodyIndex = combined.indexOf(parsedCombined.body);
    if (bodyIndex > 0) {
      frontmatterOffset = (
        combined.slice(0, bodyIndex).match(/\n/g) || []
      ).length;
    }
  }
  const targetLine = Math.max(1, combinedLine - frontmatterOffset);
  const all = Array.from(
    scroll.querySelectorAll<HTMLElement>(
      '.content-page [data-source-line]'
    )
  );
  if (!all.length) return;
  const topLevel = all.filter(
    (el) =>
      !el.parentElement?.closest('.content-page [data-source-line]')
  );
  const candidates = topLevel.length ? topLevel : all;
  let best: HTMLElement | null = null;
  let bestLine = -Infinity;
  let first: HTMLElement | null = null;
  for (const el of candidates) {
    const line = Number(el.dataset.sourceLine);
    if (!Number.isFinite(line)) continue;
    if (!first) first = el;
    if (line <= targetLine && line >= bestLine) {
      best = el;
      bestLine = line;
    }
  }
  const target = best || first;
  if (!target) return;
  const scrollRect = scroll.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const top = scroll.scrollTop + (targetRect.top - scrollRect.top) - 18;
  scroll.scrollTo({
    top: Math.max(0, top),
    behavior: smooth ? 'smooth' : 'auto',
  });
}

function onEditorCursorLine(line: number) {
  syncPreviewToSourceLine(line, true);
}

function onEditorScrollLine(line: number) {
  syncPreviewToSourceLine(line, false);
}

watch(
  () => projectStore.files,
  () => {
    schedulePreview();
    schedulePersist();
  },
  { deep: true }
);

watch(
  () => editorStore.importedConfig,
  () => {
    schedulePreview();
    schedulePersist();
  },
  { deep: true }
);

watch(
  activeFilePath,
  (path) => {
    if (path) projectStore.setActive(path);
  },
  { immediate: true }
);

watch(
  () => workspaceStore.activeTabId,
  () => {
    schedulePersist();
  }
);

function onSelectFile(path: string) {
  workspaceStore.openFile(path);
  projectStore.setActive(path);
  workspaceStore.mobileSidebarOpen = false;
  mobilePreviewOpen.value = false;
}

function onActivitySelect(view: ActivityView) {
  const isActive =
    workspaceStore.activeActivity === view && !workspaceStore.sidebarCollapsed;
  if (isActive && !isMobileViewport()) {
    workspaceStore.toggleSidebar();
    return;
  }
  workspaceStore.setActivity(view);
  if (isMobileViewport()) workspaceStore.mobileSidebarOpen = true;
}

function onOpenChat() {
  workspaceStore.openChat();
  workspaceStore.mobileSidebarOpen = false;
}

function toggleMobileSidebar() {
  workspaceStore.mobileSidebarOpen = !workspaceStore.mobileSidebarOpen;
}

function onAddChapter() {
  const path = projectStore.addChapter();
  workspaceStore.openFile(path);
  projectStore.setActive(path);
  showMessage(`已新建章节：${path}`);
  schedulePreview();
  schedulePersist();
}

function onRenameFile(path: string) {
  const current = pathBasename(path);
  const next = window.prompt('输入新的文件名', current);
  if (!next) return;
  try {
    const renamed = projectStore.renameFile(path, next);
    workspaceStore.renameFilePath(path, renamed);
    showMessage(`已重命名为：${renamed}`);
    schedulePreview();
    schedulePersist();
  } catch (error) {
    showMessage(
      `重命名失败：${error instanceof Error ? error.message : String(error)}`,
      'error'
    );
  }
}

function onDeleteFile(path: string) {
  if (!window.confirm(`确定删除 ${path} 吗？`)) return;
  try {
    projectStore.deleteFile(path);
    workspaceStore.removeFilePath(path);
    showMessage(`已删除：${path}`);
    schedulePreview();
    schedulePersist();
  } catch (error) {
    showMessage(
      `删除失败：${error instanceof Error ? error.message : String(error)}`,
      'error'
    );
  }
}

async function onQmdFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const path = projectStore.importQmdFile(file.name, text);
    workspaceStore.openFile(path);
    projectStore.setActive(path);
    showMessage(`已导入 qmd：${path}`);
    await editorStore.refreshPreview(
      combinedSource.value,
      projectConfigResult.value.config
    );
    schedulePersist();
  } catch (error) {
    showMessage(
      `导入 qmd 失败：${error instanceof Error ? error.message : String(error)}`,
      'error'
    );
  }
}

async function onConfigFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = parseConfigText(text, file.name);
    const isJson =
      file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{');
    const nextContent = isJson
      ? dumpConfigYaml(parsed.config)
      : text.trimEnd() + '\n';
    projectStore.setFileContent(CONFIG_FILE, nextContent);
    workspaceStore.openFile(CONFIG_FILE);
    showMessage(
      `已导入配置到 ${CONFIG_FILE}：${file.name}${
        parsed.warnings.length ? `；${parsed.warnings.join('；')}` : ''
      }`
    );
    await editorStore.refreshPreview(
      combinedSource.value,
      projectConfigResult.value.config
    );
    schedulePersist();
  } catch (error) {
    showMessage(
      `导入配置失败：${error instanceof Error ? error.message : String(error)}`,
      'error'
    );
  }
}

function clearConfig() {
  editorStore.clearImportedConfig();
  showMessage('已清除导入覆盖配置，恢复使用 config.yaml 与 qmd frontmatter');
  schedulePreview();
  schedulePersist();
}

function onExportDocx() {
  void editorStore.exportDocx(
    combinedSource.value,
    projectConfigResult.value.config
  );
}

function onClosePreview() {
  if (isMobileViewport()) {
    mobilePreviewOpen.value = false;
  } else {
    workspaceStore.closePreview();
  }
}

function onTogglePreview() {
  workspaceStore.previewVisible = true;
  workspaceStore.persist();
  if (isMobileViewport()) {
    mobilePreviewOpen.value = true;
  }
}

function zoomOutPreview() {
  previewZoom.value = Math.max(50, previewZoom.value - 10);
}

function zoomInPreview() {
  previewZoom.value = Math.min(160, previewZoom.value + 10);
}

function resetPreviewZoom() {
  previewZoom.value = 100;
}

function refreshPreviewNow() {
  void editorStore.refreshPreview(
    combinedSource.value,
    projectConfigResult.value.config
  );
}

onMounted(() => {
  refreshPreviewNow();
});

onBeforeUnmount(() => {
  window.clearTimeout(previewTimer);
  window.clearTimeout(persistTimer);
});
</script>

<template>
  <div
    class="app"
    :class="{
      'side-open': workspaceStore.mobileSidebarOpen,
      'is-resizing': Boolean(resizing),
    }"
    :style="appStyle"
  >
    <ActivityBar
      :active-activity="workspaceStore.activeActivity"
      :sidebar-collapsed="workspaceStore.sidebarCollapsed"
      :chat-active="chatActive"
      :preview-visible="workspaceStore.previewVisible"
      :exporting="editorStore.exporting"
      @select="onActivitySelect"
      @open-chat="onOpenChat"
      @toggle-preview="onTogglePreview"
      @export="onExportDocx"
      @login="onLogin"
    />
    <div
      class="sidebar-overlay"
      :class="{ show: workspaceStore.mobileSidebarOpen }"
      @click="workspaceStore.mobileSidebarOpen = false"
    ></div>
    <aside
      ref="sidebarEl"
      class="sidebar"
      :class="{
        'is-collapsed': workspaceStore.sidebarCollapsed,
        'mobile-open': workspaceStore.mobileSidebarOpen,
      }"
      aria-label="项目侧边栏"
    >
      <div class="sidebar-inner">
        <div class="sidebar-view">
          <FileExplorer
            v-if="workspaceStore.activeActivity === 'explorer'"
            :files="projectStore.files"
            :active-path="activeFilePath || projectStore.activePath"
            @select="onSelectFile"
            @add="onAddChapter"
            @import="qmdInput?.click()"
            @rename="onRenameFile"
            @delete="onDeleteFile"
          />
          <OutlinePanel
            v-else-if="workspaceStore.activeActivity === 'outline'"
            :source="combinedSource"
            :config="editorStore.resolvedConfig"
          />
          <ConfigPanel
            v-else
            :config="editorStore.resolvedConfig"
            :imported-config="editorStore.importedConfig"
            :config-file="
              projectStore.files.some((file) => file.path === CONFIG_FILE)
                ? CONFIG_FILE
                : ''
            "
            :warnings="editorStore.configWarnings"
            @import="configInput?.click()"
            @clear="clearConfig"
          />
        </div>
      </div>
    </aside>
    <div
      v-if="!workspaceStore.sidebarCollapsed"
      class="resize-handle sidebar-resize"
      title="拖动调整资源管理器宽度，双击恢复默认"
      @pointerdown="startResize('sidebar', $event)"
      @dblclick="resetSidebarWidth"
    ></div>

    <main ref="mainEl" class="main">
      <section class="chat-pane editor-pane">
        <header class="topbar">
          <button
            type="button"
            class="icon-btn menu-btn"
            aria-label="打开菜单"
            @click="toggleMobileSidebar"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M4 8h16M4 15h11" />
            </svg>
          </button>
          <span class="mobile-conversation-title">
            {{ workspaceStore.activeTabTitle }}
          </span>
          <button
            type="button"
            class="icon-btn mobile-doc-btn"
            aria-label="预览文档"
            :aria-pressed="mobilePreviewOpen"
            @click="mobilePreviewOpen = !mobilePreviewOpen"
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
        </header>

        <MainTabs
          :tabs="workspaceStore.openTabs"
          :active-tab-id="workspaceStore.activeTabId"
          @select="workspaceStore.selectTab"
          @close="workspaceStore.closeTab"
        />

        <div v-if="notices.length" class="notice-area">
          <div
            v-for="(notice, index) in notices"
            :key="`${notice.kind}-${index}-${notice.text}`"
            class="notice"
            :class="`is-${notice.kind}`"
          >
            {{ notice.text }}
          </div>
        </div>

        <div class="main-content">
          <QmdEditor
            v-if="activeTab?.kind === 'file' && activeFile"
            :model-value="activeFileContent"
            :filename="activeFilePath"
            @update:model-value="onQmdChange"
            @cursor-line="onEditorCursorLine"
            @scroll-line="onEditorScrollLine"
          />
          <AiChatPanel v-else-if="activeTab?.kind === 'chat'" />
          <div v-else class="empty-editor-state">
            <h2>没有打开的标签页</h2>
            <p>从资源管理器打开 qmd 文件，或进入 AI 对话。</p>
            <div class="empty-editor-actions">
              <button
                type="button"
                class="btn is-primary"
                @click="onSelectFile(ROOT_QMD)"
              >
                打开 thesis.qmd
              </button>
              <button type="button" class="btn" @click="onOpenChat">
                打开 AI 对话
              </button>
            </div>
          </div>
        </div>
      </section>

      <div
        v-if="workspaceStore.previewVisible"
        class="resize-handle preview-resize"
        title="拖动调整预览区宽度，双击恢复默认"
        @pointerdown="startResize('preview', $event)"
        @dblclick="resetPreviewWidth"
      ></div>

      <aside
        v-if="workspaceStore.previewVisible"
        ref="docPaneEl"
        class="doc-pane preview-pane"
        :class="{ 'mobile-open': mobilePreviewOpen }"
        aria-label="论文预览"
      >
        <div class="preview-toolbar">
          <div class="preview-toolbar-title">
            <svg
              class="preview-toolbar-icon"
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
            <span>论文预览</span>
            <span class="preview-mode-badge">
              {{ editorStore.resolvedConfig.blind ? '盲审' : '普通' }}
            </span>
          </div>
          <div class="preview-toolbar-actions">
            <button
              type="button"
              class="preview-tool-btn"
              title="缩小预览"
              aria-label="缩小预览"
              :disabled="previewZoom <= 50"
              @click="zoomOutPreview"
            >
              −
            </button>
            <button
              type="button"
              class="preview-zoom-label"
              title="重置为 100%"
              aria-label="重置预览缩放"
              @click="resetPreviewZoom"
            >
              {{ previewZoom }}%
            </button>
            <button
              type="button"
              class="preview-tool-btn"
              title="放大预览"
              aria-label="放大预览"
              :disabled="previewZoom >= 160"
              @click="zoomInPreview"
            >
              ＋
            </button>
            <span class="preview-tool-divider" aria-hidden="true"></span>
            <button
              type="button"
              class="preview-tool-btn"
              title="重新渲染预览"
              aria-label="重新渲染预览"
              @click="refreshPreviewNow"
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
                <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                <path d="M20 5v6h-6" />
              </svg>
            </button>
            <button
              type="button"
              class="preview-tool-btn preview-close-btn"
              title="关闭预览"
              aria-label="关闭预览"
              @click="onClosePreview"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>
        <div ref="previewScrollEl" class="doc-scroll">
          <div class="doc-paper" :style="{ zoom: `${previewZoom}%` }">
            <ThesisPreview
              :html="editorStore.previewHtml"
              :error="editorStore.previewError"
            />
          </div>
        </div>
      </aside>
    </main>

    <input
      ref="qmdInput"
      class="sr-input"
      type="file"
      accept=".qmd,.md,.markdown,.txt"
      @change="onQmdFile"
    />
    <input
      ref="configInput"
      class="sr-input"
      type="file"
      accept=".yaml,.yml,.json"
      @change="onConfigFile"
    />
  </div>
</template>
