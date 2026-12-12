/** 领域模型：与 GitHub GraphQL 响应解耦后供 UI 使用的类型 */

export interface PageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

/** 反向分页（last + before）游标：列表条目只能从尾部往前翻才能从新到旧 */
export interface TailPageInfo {
  hasPreviousPage: boolean;
  startCursor: string | null;
}

export interface Viewer {
  login: string;
  avatarUrl: string;
  starredTotal: number;
}

/** 仓库的最小公共字段（星标列表与列表条目共用） */
export interface RepoSummary {
  id: string;
  nameWithOwner: string;
  description: string | null;
  stargazerCount: number;
  url: string;
  primaryLanguage: { name: string } | null;
}

/**
 * 星标仓库：比 RepoSummary 多一个 starredAt。
 * 注意 `UserList.items` 返回的是 RepositoryConnection，edge 上不带 starredAt，
 * 所以列表视图里该字段需要从全局星标缓存回填，缺失时 UI 不渲染日期行。
 */
export interface StarredRepo extends RepoSummary {
  starredAt: string;
}

export interface UserList {
  id: string;
  name: string;
  description: string | null;
  isPrivate: boolean;
  itemCount: number;
}

/** listId -> 该列表包含的仓库 node id 集合 */
export type ListMembership = Record<string, Set<string>>;

/** 卡片渲染需要的形状：星标视图有日期，列表视图可能没有 */
export type CardRepo = RepoSummary & { starredAt?: string | null };