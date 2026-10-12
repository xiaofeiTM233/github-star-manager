import { GraphQLClient, type ClientError } from 'graphql-request';
import { tokenItem } from './storage';

const ENDPOINT = 'https://api.github.com/graphql';

// ---------- 类型 ----------

export interface Viewer {
  login: string;
  avatarUrl: string;
  starredTotal: number;
}

export interface StarredRepo {
  id: string;
  nameWithOwner: string;
  description: string | null;
  stargazerCount: number;
  url: string;
  starredAt: string;
  primaryLanguage: { name: string } | null;
}

export interface UserList {
  id: string;
  name: string;
  description: string | null;
  isPrivate: boolean;
  itemCount: number;
  /** 列表内仓库的 GraphQL node id 集合 */
  repoIds: Set<string>;
}

interface PageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

// ---------- 错误格式化（只展示原始响应内容与状态码） ----------

export function formatError(err: unknown): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const ce = err as ClientError;
    const status = ce.response?.status ?? '';
    const gqlErrors = ce.response?.errors?.map((e) => e.message).join('; ');
    return [status, gqlErrors ?? ce.message].filter(Boolean).join(' ');
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

/** 5xx 网关类错误属于瞬时故障，可安全重试 */
export function isTransientError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'response' in err) {
    const status = (err as ClientError).response?.status ?? 0;
    return status >= 500 || status === 0;
  }
  return false;
}

async function getClient(): Promise<GraphQLClient> {
  const token = (await tokenItem.getValue()) || '';
  if (!token) throw new Error('未配置 GitHub Token，请先在设置页添加');
  return new GraphQLClient(ENDPOINT, { headers: { Authorization: `Bearer ${token}` } });
}

// ---------- 查询 ----------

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

const LISTS_PAGE_QUERY = /* GraphQL */ `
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
          items(first: 100) {
            totalCount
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
  }
`;

const LIST_ITEMS_PAGE_QUERY = /* GraphQL */ `
  query ListItems($id: ID!, $first: Int!, $after: String) {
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

const STARS_PAGE_QUERY = /* GraphQL */ `
  query Stars($first: Int!, $after: String) {
    viewer {
      starredRepositories(first: $first, after: $after, orderBy: { field: STARRED_AT, direction: DESC }) {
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

interface ViewerResp {
  viewer: {
    login: string;
    avatarUrl: string;
    starredRepositories: { totalCount: number };
  };
}

interface ListsResp {
  viewer: {
    lists: {
      pageInfo: PageInfo;
      nodes: Array<{
        id: string;
        name: string;
        description: string | null;
        isPrivate: boolean;
        items: {
          totalCount: number;
          pageInfo: PageInfo;
          nodes: Array<{ id?: string } | null>;
        };
      }> | null;
    };
  };
}

interface StarsResp {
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
      } | null>;
    };
  };
}

export async function fetchViewer(): Promise<Viewer> {
  const client = await getClient();
  const { viewer } = await client.request<ViewerResp>(VIEWER_QUERY);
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
  // 分页拉取全部列表
  do {
    const resp: ListsResp = await client.request<ListsResp>(LISTS_PAGE_QUERY, { first: 50, after });
    const viewer = resp.viewer;
    const conn = viewer.lists;
    for (const node of conn.nodes ?? []) {
      let repoIds = new Set<string>(
        (node.items.nodes ?? []).map((n) => n?.id).filter((id): id is string => !!id),
      );
      // 列表内条目超过 100 时继续分页
      if (node.items.pageInfo.hasNextPage) {
        let itemsAfter = node.items.pageInfo.endCursor;
        do {
          const resp = await client.request<{
            node: null | { items: { pageInfo: PageInfo; nodes: Array<{ id?: string } | null> } };
          }>(LIST_ITEMS_PAGE_QUERY, { id: node.id, first: 100, after: itemsAfter });
          const items = resp.node?.items;
          if (!items) break;
          repoIds = new Set<string>([
            ...repoIds,
            ...(items.nodes ?? []).map((n) => n?.id).filter((id): id is string => !!id),
          ]);
          itemsAfter = items.pageInfo.hasNextPage ? items.pageInfo.endCursor : null;
        } while (itemsAfter);
      }
      lists.push({
        id: node.id,
        name: node.name,
        description: node.description,
        isPrivate: node.isPrivate,
        itemCount: node.items.totalCount,
        repoIds,
      });
    }
    after = conn.pageInfo.hasNextPage ? conn.pageInfo.endCursor : null;
  } while (after);
  return lists;
}

export async function fetchAllStarred(maxPages = 10): Promise<StarredRepo[]> {
  const client = await getClient();
  const repos: StarredRepo[] = [];
  let after: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    const resp: StarsResp = await client.request<StarsResp>(STARS_PAGE_QUERY, { first: 100, after });
    const viewer = resp.viewer;
    const conn = viewer.starredRepositories;
    for (const edge of conn.edges ?? []) {
      if (!edge) continue;
      repos.push({ ...edge.node, starredAt: edge.starredAt });
    }
    if (!conn.pageInfo.hasNextPage) break;
    after = conn.pageInfo.endCursor;
  }
  return repos;
}

// ---------- 变更 ----------

export async function createList(name: string, description: string, isPrivate: boolean): Promise<void> {
  const client = await getClient();
  await client.request(
    /* GraphQL */ `
      mutation CreateList($input: CreateUserListInput!) {
        createUserList(input: $input) {
          list {
            id
          }
        }
      }
    `,
    { input: { name, description: description || undefined, isPrivate } },
  );
}

export async function updateList(
  listId: string,
  fields: { name?: string; description?: string; isPrivate?: boolean },
): Promise<void> {
  const client = await getClient();
  await client.request(
    /* GraphQL */ `
      mutation UpdateList($input: UpdateUserListInput!) {
        updateUserList(input: $input) {
          list {
            id
          }
        }
      }
    `,
    { input: { listId, ...fields } },
  );
}

export async function deleteList(listId: string): Promise<void> {
  const client = await getClient();
  await client.request(
    /* GraphQL */ `
      mutation DeleteList($input: DeleteUserListInput!) {
        deleteUserList(input: $input) {
          user {
            id
          }
        }
      }
    `,
    { input: { listId } },
  );
}

/**
 * 更新仓库所属列表（全量覆盖语义：listIds 为该仓库应归属的全部列表 id）。
 */
export async function updateItemLists(itemId: string, listIds: string[]): Promise<void> {
  const client = await getClient();
  await client.request(
    /* GraphQL */ `
      mutation UpdateItemLists($input: UpdateUserListsForItemInput!) {
        updateUserListsForItem(input: $input) {
          lists {
            nodes {
              id
            }
          }
        }
      }
    `,
    { input: { itemId, listIds } },
  );
}
