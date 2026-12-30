<script setup lang="ts">
import { computed } from 'vue';

import type { ThesisConfig } from '../core/config';

const props = defineProps<{
  config: ThesisConfig;
  importedConfig: Record<string, unknown>;
  configFile?: string;
  warnings: string[];
}>();

const emit = defineEmits<{
  import: [];
  clear: [];
}>();

const importedKeys = computed(() => Object.keys(props.importedConfig || {}));

const metaRows = computed(() => {
  const config = props.config;
  return [
    ['标题', config['title-zh'] || config['title-en'] || '未填写'],
    ['作者', config['author-zh'] || config['author-en'] || '未填写'],
    ['学校', config.school || '未填写'],
    ['专业', config['major-zh'] || '未填写'],
    ['导师', config['supervisor-zh'] || '未填写'],
    ['类型', config['degree-type'] === 'professional' ? '专业学位' : '学术学位'],
    ['系统', config.system || 'windows'],
    ['盲审', config.blind ? '开启' : '关闭'],
  ];
});
</script>

<template>
  <div class="sidebar-panel">
    <div class="sidebar-panel-head">
      <span>论文配置</span>
      <span class="sidebar-panel-count">
        {{
          importedKeys.length
            ? `${importedKeys.length} 项导入覆盖`
            : configFile || '默认配置'
        }}
      </span>
    </div>
    <div class="sidebar-panel-body">
      <div class="config-actions">
        <button type="button" class="btn is-primary" @click="emit('import')">
          导入配置文件
        </button>
        <button
          v-if="importedKeys.length"
          type="button"
          class="btn"
          @click="emit('clear')"
        >
          清除导入配置
        </button>
      </div>
      <div class="config-section-title">当前生效配置</div>
      <div class="config-meta">
        <div
          v-for="[label, value] in metaRows"
          :key="label"
          class="config-row"
        >
          <span>{{ label }}</span>
          <strong>{{ value }}</strong>
        </div>
      </div>
      <div v-if="warnings.length" class="config-section-title">提示</div>
      <div v-for="(warning, index) in warnings" :key="index" class="config-warning">
        {{ warning }}
      </div>
    </div>
  </div>
</template>
