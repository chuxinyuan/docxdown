import { defineStore } from 'pinia';

import {
  DEFAULT_CONFIG,
  configTitle,
  parseConfigText,
  type ThesisConfig,
} from '../core/config';
import { buildThesisModel, renderPreviewHtml } from '../core/thesis';

const STORAGE_KEY = 'docxdown-editor-v1';
const LEGACY_STORAGE_KEY = 'docxdown-project-v1';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const useEditorStore = defineStore('editor', {
  state: () => ({
    importedConfig: {} as Record<string, unknown>,
    resolvedConfig: { ...DEFAULT_CONFIG } as ThesisConfig,
    previewHtml: '',
    warnings: [] as string[],
    configWarnings: [] as string[],
    previewError: '',
    exportError: '',
    exporting: false,
    savedAt: 0,
    hydrated: false,
  }),
  getters: {
    title(state): string {
      return configTitle(state.resolvedConfig);
    },
    author(state): string {
      const config = state.resolvedConfig;
      return String(config['author-zh'] || config['author-en'] || '');
    },
  },
  actions: {
    hydrate() {
      if (this.hydrated) return;
      try {
        const raw =
          localStorage.getItem(STORAGE_KEY) ||
          localStorage.getItem(LEGACY_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as {
            importedConfig?: Record<string, unknown>;
          };
          if (
            saved.importedConfig &&
            typeof saved.importedConfig === 'object' &&
            !Array.isArray(saved.importedConfig)
          ) {
            this.importedConfig = saved.importedConfig;
          }
        }
      } catch {
        // 本地存储不可用时使用默认配置
      }
      this.hydrated = true;
    },
    persist() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            importedConfig: this.importedConfig,
          })
        );
        this.savedAt = Date.now();
      } catch {
        // 忽略本地存储失败
      }
    },
    async refreshPreview(
      source: string,
      projectConfig: Record<string, unknown> = {}
    ) {
      this.previewError = '';
      try {
        const model = buildThesisModel(source, {
          ...projectConfig,
          ...this.importedConfig,
        });
        this.resolvedConfig = model.config;
        this.warnings = model.warnings;
        this.previewHtml = await renderPreviewHtml(model);
      } catch (error) {
        this.previewError =
          error instanceof Error ? error.message : String(error);
      }
    },
    importConfigText(text: string, filename = '') {
      const result = parseConfigText(text, filename);
      this.importedConfig = result.config as Record<string, unknown>;
      this.configWarnings = result.warnings;
      this.exportError = '';
    },
    clearImportedConfig() {
      this.importedConfig = {};
      this.configWarnings = [];
    },
    async exportDocx(
      source: string,
      projectConfig: Record<string, unknown> = {}
    ) {
      if (this.exporting) return;
      this.exporting = true;
      this.exportError = '';
      try {
        const { generateDocxBlob } = await import('../core/docx');
        const blob = await generateDocxBlob(source, {
          ...projectConfig,
          ...this.importedConfig,
        });
        const name = `${configTitle(this.resolvedConfig).replace(/[\\/:*?"<>|]/g, '_')}.docx`;
        downloadBlob(blob, name);
      } catch (error) {
        this.exportError =
          error instanceof Error ? error.message : String(error);
      } finally {
        this.exporting = false;
      }
    },
  },
});
