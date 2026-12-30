import { defineStore } from 'pinia';

import { ROOT_QMD, pathBasename } from '../core/project';

export type ActivityView = 'explorer' | 'outline' | 'config';

export interface FileTab {
  id: string;
  kind: 'file';
  path: string;
}

export interface ChatTab {
  id: 'ai-chat';
  kind: 'chat';
}

export type MainTab = FileTab | ChatTab;

const STORAGE_KEY = 'docxdown-workspace-v1';

function fileTabId(path: string): string {
  return `file:${path}`;
}

function isTab(value: unknown): value is MainTab {
  if (!value || typeof value !== 'object') return false;
  const tab = value as Partial<MainTab>;
  if (tab.kind === 'chat') return true;
  return tab.kind === 'file' && typeof tab.path === 'string';
}

export const useWorkspaceStore = defineStore('workspace', {
  state: () => ({
    activeActivity: 'explorer' as ActivityView,
    sidebarCollapsed: false,
    mobileSidebarOpen: false,
    sidebarWidth: 260,
    previewWidth: null as number | null,
    previewVisible: true,
    openTabs: [] as MainTab[],
    activeTabId: '',
    hydrated: false,
  }),
  getters: {
    activeTab(state): MainTab | null {
      return (
        state.openTabs.find((tab) => tab.id === state.activeTabId) ||
        state.openTabs[0] ||
        null
      );
    },
    activeFilePath(): string {
      const tab = this.activeTab;
      return tab?.kind === 'file' ? tab.path : '';
    },
    activeTabTitle(): string {
      const tab = this.activeTab;
      if (!tab) return 'DOCXDOWN';
      if (tab.kind === 'chat') return 'AI 对话';
      return pathBasename(tab.path);
    },
  },
  actions: {
    hydrate(filePaths: string[]) {
      if (this.hydrated) return;
      const valid = new Set(filePaths);
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as {
            activeActivity?: unknown;
            sidebarCollapsed?: unknown;
            sidebarWidth?: unknown;
            previewWidth?: unknown;
            previewVisible?: unknown;
            openTabs?: unknown;
            activeTabId?: unknown;
          };
          if (
            saved.activeActivity === 'explorer' ||
            saved.activeActivity === 'outline' ||
            saved.activeActivity === 'config'
          ) {
            this.activeActivity = saved.activeActivity;
          }
          this.sidebarCollapsed = Boolean(saved.sidebarCollapsed);
          if (typeof saved.sidebarWidth === 'number') {
            this.sidebarWidth = Math.min(
              420,
              Math.max(180, Math.round(saved.sidebarWidth))
            );
          }
          if (typeof saved.previewWidth === 'number') {
            this.previewWidth = Math.min(
              1100,
              Math.max(260, Math.round(saved.previewWidth))
            );
          }
          if (typeof saved.previewVisible === 'boolean') {
            this.previewVisible = saved.previewVisible;
          }
          const tabs: MainTab[] = [];
          if (Array.isArray(saved.openTabs)) {
            for (const item of saved.openTabs) {
              if (!isTab(item)) continue;
              if (item.kind === 'chat') {
                if (!tabs.some((tab) => tab.kind === 'chat')) {
                  tabs.push({ id: 'ai-chat', kind: 'chat' });
                }
              } else if (valid.has(item.path)) {
                const id = fileTabId(item.path);
                if (!tabs.some((tab) => tab.id === id)) {
                  tabs.push({ id, kind: 'file', path: item.path });
                }
              }
            }
          }
          this.openTabs = tabs;
          if (
            typeof saved.activeTabId === 'string' &&
            tabs.some((tab) => tab.id === saved.activeTabId)
          ) {
            this.activeTabId = saved.activeTabId;
          }
        }
      } catch {
        // 忽略损坏的本地状态
      }
      if (this.openTabs.length === 0) {
        if (valid.has(ROOT_QMD)) {
          this.openTabs = [
            { id: fileTabId(ROOT_QMD), kind: 'file', path: ROOT_QMD },
          ];
        } else if (filePaths.length > 0) {
          this.openTabs = [
            { id: fileTabId(filePaths[0]), kind: 'file', path: filePaths[0] },
          ];
        }
      }
      if (!this.activeTabId && this.openTabs.length > 0) {
        this.activeTabId = this.openTabs[0].id;
      }
      this.hydrated = true;
    },
    persist() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            activeActivity: this.activeActivity,
            sidebarCollapsed: this.sidebarCollapsed,
            sidebarWidth: this.sidebarWidth,
            previewWidth: this.previewWidth,
            previewVisible: this.previewVisible,
            openTabs: this.openTabs,
            activeTabId: this.activeTabId,
          })
        );
      } catch {
        // 忽略本地存储失败
      }
    },
    setActivity(view: ActivityView) {
      this.activeActivity = view;
      this.sidebarCollapsed = false;
      this.persist();
    },
    toggleSidebar() {
      this.sidebarCollapsed = !this.sidebarCollapsed;
      this.persist();
    },
    setSidebarWidth(width: number) {
      this.sidebarWidth = Math.min(420, Math.max(180, Math.round(width)));
      this.persist();
    },
    setPreviewWidth(width: number | null) {
      this.previewWidth =
        width === null ? null : Math.min(1100, Math.max(260, Math.round(width)));
      this.persist();
    },
    closePreview() {
      this.previewVisible = false;
      this.persist();
    },
    togglePreview() {
      this.previewVisible = !this.previewVisible;
      this.persist();
    },
    openFile(path: string) {
      const id = fileTabId(path);
      let tab = this.openTabs.find((item) => item.id === id);
      if (!tab) {
        tab = { id, kind: 'file', path };
        this.openTabs.push(tab);
      }
      this.activeTabId = id;
      this.persist();
    },
    openChat() {
      let tab = this.openTabs.find((item) => item.kind === 'chat');
      if (!tab) {
        tab = { id: 'ai-chat', kind: 'chat' };
        this.openTabs.push(tab);
      }
      this.activeTabId = tab.id;
      this.persist();
    },
    selectTab(id: string) {
      if (!this.openTabs.some((tab) => tab.id === id)) return;
      this.activeTabId = id;
      this.persist();
    },
    closeTab(id: string) {
      const index = this.openTabs.findIndex((tab) => tab.id === id);
      if (index < 0) return;
      const wasActive = this.activeTabId === id;
      this.openTabs = this.openTabs.filter((tab) => tab.id !== id);
      if (wasActive) {
        const next =
          this.openTabs[index] || this.openTabs[index - 1] || null;
        this.activeTabId = next?.id || '';
      }
      this.persist();
    },
    renameFilePath(oldPath: string, newPath: string) {
      const oldId = fileTabId(oldPath);
      const newId = fileTabId(newPath);
      const tab = this.openTabs.find((item) => item.id === oldId);
      if (!tab || tab.kind !== 'file') return;
      tab.path = newPath;
      tab.id = newId;
      if (this.activeTabId === oldId) this.activeTabId = newId;
      this.persist();
    },
    removeFilePath(path: string) {
      const id = fileTabId(path);
      if (!this.openTabs.some((tab) => tab.id === id)) return;
      this.closeTab(id);
    },
  },
});
