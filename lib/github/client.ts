import { GraphQLClient } from 'graphql-request';
import { loadToken } from '../storage';

export const ENDPOINT = 'https://api.github.com/graphql';

/** 未配置 Token 属于「用户可自行修复」的状态，需要与网络/权限错误区分展示 */
export class MissingTokenError extends Error {
  constructor() {
    super('未配置 GitHub Token，请先在设置页添加');
    this.name = 'MissingTokenError';
  }
}

export async function getClient(): Promise<GraphQLClient> {
  const token = await loadToken();
  if (!token) throw new MissingTokenError();
  return new GraphQLClient(ENDPOINT, {
    headers: { Authorization: `Bearer ${token}` },
  });
}