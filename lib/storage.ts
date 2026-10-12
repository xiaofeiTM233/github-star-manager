import { storage } from 'wxt/utils/storage';

/** GitHub PAT，保存在浏览器本地存储中 */
export const tokenItem = storage.defineItem<string>('local:githubToken', {
  fallback: '',
});
