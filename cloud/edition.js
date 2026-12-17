import { config, logout } from './access.js';
export const cloud = {
  preview: config.preview,
  label: config.preview ? 'Qwen local · Prévia' : 'Qwen · Bedrock',
  logout,
};
