<script setup lang="ts">
import { computed, ref } from 'vue';

import { CONFIG_FILE, ROOT_QMD } from '../core/project';

interface ExplorerFile {
  path: string;
  content: string;
}

interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children: TreeNode[];
}

interface FlatRow {
  name: string;
  path: string;
  type: 'file' | 'folder';
  depth: number;
  collapsed?: boolean;
}

const props = defineProps<{
  files: ExplorerFile[];
  activePath: string;
}>();

const emit = defineEmits<{
  select: [path: string];
  add: [];
  import: [];
  rename: [path: string];
  delete: [path: string];
}>();

const collapsed = ref<Set<string>>(new Set());

const tree = computed<TreeNode[]>(() => {
  const root: TreeNode = {
    name: '',
    path: '',
    type: 'folder',
    children: [],
  };
  for (const file of props.files) {
    const parts = file.path.split('/').filter(Boolean);
    let current = root;
    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      const path = parts.slice(0, index + 1).join('/');
      let child = current.children.find((item) => item.name === part);
      if (!child) {
        child = {
          name: part,
          path,
          type: isFile ? 'file' : 'folder',
          children: [],
        };
        current.children.push(child);
      }
      current = child;
    });
  }
  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.path === ROOT_QMD) return -1;
      if (b.path === ROOT_QMD) return 1;
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });
    nodes.forEach((node) => sortNodes(node.children));
  };
  sortNodes(root.children);
  return root.children;
});

const rows = computed<FlatRow[]>(() => {
  const output: FlatRow[] = [];
  const walk = (nodes: TreeNode[], depth: number) => {
    for (const node of nodes) {
      const isCollapsed = collapsed.value.has(node.path);
      output.push({
        name: node.name,
        path: node.path,
        type: node.type,
        depth,
        collapsed: isCollapsed,
      });
      if (node.type === 'folder' && !isCollapsed) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(tree.value, 0);
  return output;
});

function toggleFolder(path: string) {
  const next = new Set(collapsed.value);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  collapsed.value = next;
}

function displayName(path: string): string {
  const name = path.split('/').pop() || path;
  if (path === ROOT_QMD) return 'thesis.qmd';
  return name.replace(/\.qmd$/i, '');
}
</script>

<template>
  <div class="explorer">
    <div class="explorer-head">
      <span>资源管理器</span>
      <div class="explorer-head-actions">
        <button
          type="button"
          class="explorer-add"
          title="导入 qmd"
          aria-label="导入 qmd"
          @click="emit('import')"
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
            <path d="M12 16V4" />
            <path d="m7 9 5-5 5 5" />
            <path d="M4 20h16" />
          </svg>
        </button>
        <button
          type="button"
          class="explorer-add"
          title="新建章节"
          aria-label="新建章节"
          @click="emit('add')"
        >
          ＋
        </button>
      </div>
    </div>
    <div class="explorer-tree" role="tree" aria-label="项目文件">
      <div
        v-for="row in rows"
        :key="row.path"
        class="explorer-row"
        :class="{
          'is-active': row.type === 'file' && row.path === activePath,
          'is-folder': row.type === 'folder',
        }"
        :style="{ paddingLeft: `${10 + row.depth * 14}px` }"
        @click="
          row.type === 'folder' ? toggleFolder(row.path) : emit('select', row.path)
        "
      >
        <span v-if="row.type === 'folder'" class="explorer-caret">
          {{ row.collapsed ? '▸' : '▾' }}
        </span>
        <span v-else class="explorer-file-icon">▤</span>
        <span class="explorer-name">{{ row.type === 'folder' ? row.name : displayName(row.path) }}</span>
        <span
          v-if="
            row.type === 'file' &&
            row.path !== ROOT_QMD &&
            row.path !== CONFIG_FILE
          "
          class="explorer-actions"
        >
          <button
            type="button"
            class="explorer-action"
            title="重命名"
            aria-label="重命名"
            @click.stop="emit('rename', row.path)"
          >
            ✎
          </button>
          <button
            type="button"
            class="explorer-action"
            title="删除"
            aria-label="删除"
            @click.stop="emit('delete', row.path)"
          >
            ×
          </button>
        </span>
      </div>
    </div>
    <div class="explorer-foot">
      <span>{{ files.filter((file) => file.path.endsWith('.qmd')).length }} 个 qmd 文件</span>
    </div>
  </div>
</template>
