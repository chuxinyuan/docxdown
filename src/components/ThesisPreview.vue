<script setup lang="ts">
defineProps<{
  html: string;
  loading?: boolean;
  error?: string;
}>();
</script>

<template>
  <div v-if="error" class="preview-error">{{ error }}</div>
  <div v-else-if="loading && !html" class="preview-loading">
    正在渲染预览…
  </div>
  <div v-else class="preview-paper" v-html="html" />
</template>
