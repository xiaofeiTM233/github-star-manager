import { mapWithConcurrency } from '../concurrency';
import type { SortOrder } from '../storage';
import { getClient } from './client';
import type {
  ListMembership,
  PageInfo,
  RepoSummary,
  StarredRepo,
  TailPageInfo,
  UserList,
  Viewer,
} from './types';

const LISTS_PAGE_SIZE = 50;
const ITEMS_PAGE_SIZE = 100;
/** 防御性上限：个人列表数量不可能接近这个量级，超过说明返回结构异常 */
const MAX_LIST_PAGES = 20;
/** 单个列表最多翻 200 页（2 万条）。超过时宁可报错也不返回残缺归属 —— 归类是全量覆盖语义 */
const MAX_ITEM_PAGES = 200;

const VIEWER_QUERY = /* GraphQL */ `
  query Viewer {
    viewer {
      login
      avatarUrl
      starredRepositories(first: 1) {
        totalCount
      }
    }
  }
`;

/** 列表摘要：只取计数，不取条目。条目走 fetchListRepoIds / fetchListItemsPage */
const LISTS_QUERY = /* GraphQL */ `
  query Lists($first: Int!, $after: String) {
    viewer {
      lists(first: $first, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          name
          description
          isPrivate
          items(first: 1) {
            totalCount
          }
        }
      }
    }
  }
`;

const LIST_REPO_IDS_QUERY = /* GraphQL */ `
  query ListRepoIds($id: ID!, $first: Int!, $after: String) {
    node(id: $id) {
      ... on UserList {
        items(first: $first, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ... on Repository {
              id
            }
          }
        }
      }
    }
  }
`;

/**
 * 列表条目只能从尾部倒着翻：items 固定最早加入在前且不接受 orderBy。
 * 两个文档不能合并成一个 —— Relay 不允许同时传 first 和 last。
 */
const LIST_ITEMS_TAIL_QUERY = /* GraphQL */ `
  query ListItemsTail($id: ID!, $last: Int!, $before: String) {
    node(id: $id) {
      ... on UserList {
        items(last: $last, before: $before) {
          pageInfo {
            hasPreviousPage
            startCursor
          }
          nodes {
            ... on Repository {
              id
              nameWithOwner
              description
              stargazerCount
              url
              primaryLanguage {
                name
              }
            }
          }
        }
      }
    }
  }
`;

const LIST_ITEMS_HEAD_QUERY = /* GraphQL */ `
  query ListItemsHead($id: ID!, $first: Int!, $after: String) {
    node(id: $id) {
      ... on UserList {
        items(first: $first, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ... on Repository {
              id
              nameWithOwner
              description
              stargazerCount
              url
              primaryLanguage {
                name
              }
            }
          }
        }
      }
    }
  }
`;

const STARS_QUERY = /* GraphQL */ `
  query Stars($first: Int!, $after: String, $direction: OrderDirection!) {
    viewer {
      starredRepositories(
        first: $first
        after: $after
        orderBy: { field: STARRED_AT, direction: $direction }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          starredAt
          node {
            id
            nameWithOwner
            description
            stargazerCount
            url
            primaryLanguage {
              name
            }
          }
        }
      }
    }
  }
`;

interface ViewerResponse {
  viewer: {
    login: string;
    avatarUrl: string;
    starredRepositories: { totalCount: number };
  };
}

interface ListsResponse {
  viewer: {
    lists: {
      pageInfo: PageInfo;
      nodes: Array<{
        id: string;
        name: string;
        description: string | null;
        isPrivate: boolean;
        items: { totalCount: number };
      }> | null;
    };
  };
}

interface RepoIdConnection {
  pageInfo: PageInfo;
  nodes: Array<{ id: string } | null> | null;
}

interface ListRepoIdsResponse {
  node: null | { items: RepoIdConnection };
}

type RepoNode = {
  id: string;
  nameWithOwner: string;
  description: string | null;
  stargazerCount: number;
  url: string;
  primaryLanguage: { name: string } | null;
};

interface RepoConnection {
  pageInfo: PageInfo;
  nodes: Array<RepoNode | null> | null;
}

interface TailRepoConnection {
  pageInfo: TailPageInfo;
  nodes: Array<RepoNode | null> | null;
}

interface ListItemsHeadResponse {
  node: null | { items: RepoConnection };
}

interface ListItemsTailResponse {
  node: null | { items: TailRepoConnection };
}

interface StarsResponse {
  viewer: {
    starredRepositories: {
      pageInfo: PageInfo;
      edges: Array<{
        starredAt: string;
        node: {
          id: string;
          nameWithOwner: string;
          description: string | null;
          stargazerCount: number;
          url: string;
          primaryLanguage: { name: string } | null;
        };
      } | null> | null;
    };
  };
}

export async function fetchViewer(): Promise<Viewer> {
  const client = await getClient();
  const { viewer }: ViewerResponse = await client.request<ViewerResponse>(VIEWER_QUERY);
  return {
    login: viewer.login,
    avatarUrl: viewer.avatarUrl,
    starredTotal: viewer.starredRepositories.totalCount,
  };
}

export async function fetchLists(): Promise<UserList[]> {
  const client = await getClient();
  const lists: UserList[] = [];
  let after: string | null = null;

  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const response: ListsResponse = await client.request<ListsResponse>(LISTS_QUERY, {
      first: LISTS_PAGE_SIZE,
      after,
    });
    const connection = response.viewer.lists;

    for (const node of connection.nodes ?? []) {
      lists.push({
        id: node.id,
        name: node.name,
        description: node.description,
        isPrivate: node.isPrivate,
        itemCount: node.items.totalCount,
      });
    }

    if (!connection.pageInfo.hasNextPage) break;
    after = connection.pageInfo.endCursor;
    if (!after) break;
  }

  return lists;
}

/** 某列表包含的全部仓库 node id。列表过大时抛错而不是返回残集。 */
export async function fetchListRepoIds(listId: string): Promise<Set<string>> {
  const client = await getClient();
  const ids = new Set<string>();
  let after: string | null = null;

  for (let page = 0; page < MAX_ITEM_PAGES; page += 1) {
    const response: ListRepoIdsResponse = await client.request<ListRepoIdsResponse>(
      LIST_REPO_IDS_QUERY,
      { id: listId, first: ITEMS_PAGE_SIZE, after },
    );
    const connection = response.node?.items;
    if (!connection) return ids;

    for (const node of connection.nodes ?? []) {
      if (node?.id) ids.add(node.id);
    }

    if (!connection.pageInfo.hasNextPage) return ids;
    after = connection.pageInfo.endCursor;
    if (!after) return ids;
  }

  throw new Error('列表条目过多，暂不支持在扩展内读取完整归属');
}

/** 并发受限地拉取多个列表的归属，结果用于构架 listId -> repoId 集合 */
export async function fetchAllListRepoIds(listIds: readonly string[]): Promise<ListMembership> {
  const entries = await mapWithConcurrency(listIds, 3, async (listId) => {
    const ids = await fetchListRepoIds(listId);
    return [listId, ids] as const;
  });

  const membership: ListMembership = {};
  for (const [listId, ids] of entries) membership[listId] = ids;
  return membership;
}

/** 星标分页：direction 由排序偏好决定，DESC = 最近星标在前 */
export async function fetchStarredPage(
  first: number,
  after: string | null,
  direction: SortDirection,
): Promise<{ repos: StarredRepo[]; pageInfo: PageInfo }> {
  const client = await getClient();
  const response: StarsResponse = await client.request<StarsResponse>(STARS_QUERY, {
    first,
    after,
    direction,
  });
  const connection = response.viewer.starredRepositories;
  const repos: StarredRepo[] = [];

  for (const edge of connection.edges ?? []) {
    if (!edge) continue;
    repos.push({ ...edge.node, starredAt: edge.starredAt });
  }

  return { repos, pageInfo: connection.pageInfo };
}

function collectRepoNodes(nodes: ReadonlyArray<RepoNode | null> | null | undefined): RepoSummary[] {
  const repos: RepoSummary[] = [];
  for (const node of nodes ?? []) {
    if (node) repos.push(node);
  }
  return repos;
}

/** 列表视图分页：oldest 走正向分页，newest 从尾部倒翻并反转页内顺序；条目上没有 starredAt */
export async function fetchListItemsPage(
  listId: string,
  count: number,
  cursor: string | null,
  sort: SortOrder,
): Promise<ListItemsPage> {
  const client = await getClient();

  if (sort === 'oldest') {
    const response: ListItemsHeadResponse = await client.request<ListItemsHeadResponse>(
      LIST_ITEMS_HEAD_QUERY,
      { id: listId, first: count, after: cursor },
    );
    const connection = response.node?.items;
    if (!connection) throw new Error('列表不存在或无权访问');
    return {
      repos: collectRepoNodes(connection.nodes),
      hasMore: connection.pageInfo.hasNextPage,
      nextCursor: connection.pageInfo.endCursor,
    };
  }

  const response: ListItemsTailResponse = await client.request<ListItemsTailResponse>(
    LIST_ITEMS_TAIL_QUERY,
    { id: listId, last: count, before: cursor },
  );
  const connection = response.node?.items;
  if (!connection) throw new Error('列表不存在或无权访问');
  return {
    repos: collectRepoNodes(connection.nodes).reverse(),
    hasMore: connection.pageInfo.hasPreviousPage,
    nextCursor: connection.pageInfo.startCursor,
  };
}

export { ITEMS_PAGE_SIZE, LISTS_PAGE_SIZE };

/** GraphQL OrderDirection 的取值，避免在调用方写裸字符串 */
export type SortDirection = 'ASC' | 'DESC';

/** 列表视图单页结果：hasMore / nextCursor 已归一，调用方不用区分正反向翻页 */
export interface ListItemsPage {
  repos: RepoSummary[];
  hasMore: boolean;
  nextCursor: string | null;
}