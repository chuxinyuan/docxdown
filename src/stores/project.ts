import { defineStore } from 'pinia';

import { dumpConfigYaml } from '../core/config';
import {
  CONFIG_FILE,
  ROOT_QMD,
  appendIncludePath,
  createDefaultProject,
  ensureQmdPath,
  pathBasename,
  pathDirname,
  removeIncludePath,
  replaceIncludePath,
  resolveProjectSource,
  type ProjectFile,
} from '../core/project';
import { parseQmd } from '../core/qmd';
import { SAMPLE_CONFIG_YAML } from '../core/sample';

const STORAGE_KEY = 'docxdown-project-v2';
const LEGACY_STORAGE_KEY = 'docxdown-project-v1';

function isProjectFile(value: unknown): value is ProjectFile {
  return Boolean(
    value &&
      typeof value === 'object' &&
      typeof (value as ProjectFile).path === 'string' &&
      typeof (value as ProjectFile).content === 'string'
  );
}

export const useProjectStore = defineStore('project', {
  state: () => ({
    files: [] as ProjectFile[],
    activePath: ROOT_QMD,
    hydrated: false,
    savedAt: 0,
  }),
  getters: {
    activeFile(state): ProjectFile | null {
      return (
        state.files.find((file) => file.path === state.activePath) ||
        state.files.find((file) => file.path === ROOT_QMD) ||
        state.files[0] ||
        null
      );
    },
    resolvedSource(state): { source: string; warnings: string[] } {
      return resolveProjectSource({
        files: state.files,
        activePath: state.activePath,
      });
    },
  },
  actions: {
    hydrate() {
      if (this.hydrated) return;
      let loaded = false;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            files?: unknown;
            activePath?: unknown;
          };
          const files = Array.isArray(parsed.files)
            ? parsed.files.filter(isProjectFile)
            : [];
          if (files.length) {
            this.files = files;
            this.activePath =
              typeof parsed.activePath === 'string' &&
              files.some((file) => file.path === parsed.activePath)
                ? parsed.activePath
                : files.some((file) => file.path === ROOT_QMD)
                  ? ROOT_QMD
                  : files[0].path;
            loaded = true;
          }
        }
      } catch {
        // 本地存储损坏时回退到默认项目
      }
      if (!loaded) {
        try {
          const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
          if (legacyRaw) {
            const legacy = JSON.parse(legacyRaw) as { qmd?: unknown };
            if (typeof legacy.qmd === 'string' && legacy.qmd.trim()) {
              const rootHasFrontmatter = legacy.qmd
                .replace(/\r\n?/g, '\n')
                .startsWith('---\n');
              if (rootHasFrontmatter) {
                this.files = [{ path: ROOT_QMD, content: legacy.qmd }];
                this.activePath = ROOT_QMD;
                loaded = true;
              }
            }
          }
        } catch {
          // 忽略旧数据迁移异常
        }
      }
      if (!loaded) {
        const project = createDefaultProject();
        this.files = project.files;
        this.activePath = project.activePath;
      }
      if (!this.files.some((file) => file.path === CONFIG_FILE)) {
        let configContent = '';
        const root = this.files.find((file) => file.path === ROOT_QMD);
        if (root) {
          const parsed = parseQmd(root.content);
          if (Object.keys(parsed.frontmatter).length > 0) {
            configContent = dumpConfigYaml(parsed.frontmatter);
            root.content = parsed.body.replace(/^\n+/, '');
          }
        }
        this.files.push({
          path: CONFIG_FILE,
          content: configContent || SAMPLE_CONFIG_YAML,
        });
      }
      this.hydrated = true;
    },
    persist() {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            files: this.files,
            activePath: this.activePath,
          })
        );
        this.savedAt = Date.now();
      } catch {
        // 忽略本地存储失败
      }
    },
    setActive(path: string) {
      if (!this.files.some((file) => file.path === path)) return;
      this.activePath = path;
      this.persist();
    },
    updateActiveContent(content: string) {
      const file = this.activeFile;
      if (!file) return;
      this.updateFileContent(file.path, content);
    },
    updateFileContent(path: string, content: string) {
      const target = this.files.find((item) => item.path === path);
      if (!target) return;
      target.content = content;
    },
    setFileContent(path: string, content: string) {
      const target = this.files.find((item) => item.path === path);
      if (target) {
        target.content = content;
        return;
      }
      this.files.push({ path, content });
      this.persist();
    },
    addChapter(title = '新章节'): string {
      const chapterFiles = this.files.filter((file) =>
        file.path.startsWith('chapters/')
      );
      let number = chapterFiles.length + 1;
      let path = `chapters/${String(number).padStart(2, '0')}-${title}.qmd`;
      while (this.files.some((file) => file.path === path)) {
        number += 1;
        path = `chapters/${String(number).padStart(2, '0')}-${title}.qmd`;
      }
      const content = `# 第${number}章 ${title}\n\n在这里开始写作。\n`;
      this.files.push({ path, content });
      const root = this.files.find((file) => file.path === ROOT_QMD);
      if (root) {
        root.content = appendIncludePath(root.content, path);
      }
      this.activePath = path;
      this.persist();
      return path;
    },
    renameFile(path: string, rawName: string): string {
      if (path === ROOT_QMD || path === CONFIG_FILE) {
        throw new Error('入口文件和配置文件暂不支持重命名');
      }
      const file = this.files.find((item) => item.path === path);
      if (!file) throw new Error('文件不存在');
      const dir = pathDirname(path);
      const base = rawName.trim().replace(/[\\/:*?"<>|]/g, '_');
      if (!base) throw new Error('文件名不能为空');
      const filename = ensureQmdPath(base);
      const nextPath = dir ? `${dir}/${filename}` : filename;
      if (nextPath === path) return path;
      if (this.files.some((item) => item.path === nextPath)) {
        throw new Error(`文件已存在：${nextPath}`);
      }
      file.path = nextPath;
      for (const item of this.files) {
        if (item !== file) {
          item.content = replaceIncludePath(item.content, path, nextPath);
        }
      }
      if (this.activePath === path) this.activePath = nextPath;
      this.persist();
      return nextPath;
    },
    deleteFile(path: string) {
      if (path === ROOT_QMD || path === CONFIG_FILE) {
        throw new Error('入口文件和配置文件不能删除');
      }
      this.files = this.files.filter((item) => item.path !== path);
      for (const item of this.files) {
        item.content = removeIncludePath(item.content, path);
      }
      if (this.activePath === path) {
        this.activePath = ROOT_QMD;
      }
      this.persist();
    },
    importQmdFile(filename: string, content: string): string {
      const basename =
        pathBasename(String(filename || 'chapter.qmd'))
          .trim()
          .replace(/[\\/:*?"<>|]/g, '_') || 'chapter.qmd';
      const ensured = ensureQmdPath(basename);
      if (ensured === ROOT_QMD) {
        const root = this.files.find((file) => file.path === ROOT_QMD);
        if (root) root.content = content;
        else this.files.unshift({ path: ROOT_QMD, content });
        this.activePath = ROOT_QMD;
        this.persist();
        return ROOT_QMD;
      }
      let baseName = ensured.replace(/\.qmd$/i, '');
      let path = `chapters/${baseName}.qmd`;
      let suffix = 2;
      while (this.files.some((file) => file.path === path)) {
        path = `chapters/${baseName}-${suffix}.qmd`;
        suffix += 1;
      }
      this.files.push({ path, content });
      const root = this.files.find((file) => file.path === ROOT_QMD);
      if (root) root.content = appendIncludePath(root.content, path);
      this.activePath = path;
      this.persist();
      return path;
    },
    resetProject() {
      const project = createDefaultProject();
      this.files = project.files;
      this.activePath = project.activePath;
      this.persist();
    },
    suggestedChapterName(path: string): string {
      return pathBasename(path);
    },
  },
});
