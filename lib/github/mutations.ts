import { getClient } from './client';

const CREATE_LIST = /* GraphQL */ `
  mutation CreateList($input: CreateUserListInput!) {
    createUserList(input: $input) {
      list {
        id
      }
    }
  }
`;

const UPDATE_LIST = /* GraphQL */ `
  mutation UpdateList($input: UpdateUserListInput!) {
    updateUserList(input: $input) {
      list {
        id
      }
    }
  }
`;

const DELETE_LIST = /* GraphQL */ `
  mutation DeleteList($input: DeleteUserListInput!) {
    deleteUserList(input: $input) {
      user {
        id
      }
    }
  }
`;

const UPDATE_ITEM_LISTS = /* GraphQL */ `
  mutation UpdateItemLists($input: UpdateUserListsForItemInput!) {
    updateUserListsForItem(input: $input) {
      lists {
        id
        name
      }
    }
  }
`;

const REMOVE_STAR = /* GraphQL */ `
  mutation RemoveStar($input: RemoveStarInput!) {
    removeStar(input: $input) {
      starrable {
        id
      }
    }
  }
`;

export async function createList(
  name: string,
  description: string,
  isPrivate: boolean,
): Promise<void> {
  const client = await getClient();
  await client.request(CREATE_LIST, {
    input: { name, description: description || undefined, isPrivate },
  });
}

export async function updateList(
  listId: string,
  fields: { name?: string; description?: string; isPrivate?: boolean },
): Promise<void> {
  const client = await getClient();
  await client.request(UPDATE_LIST, { input: { listId, ...fields } });
}

export async function deleteList(listId: string): Promise<void> {
  const client = await getClient();
  await client.request(DELETE_LIST, { input: { listId } });
}

/**
 * 更新仓库所属列表。
 * **全量覆盖语义**：listIds 必须是该仓库应归属的完整集合，少传等于移除。
 * 调用方必须传入「点击前」从服务端同步到的归属再叠加本次改动，不能在乐观更新后的缓存上推导。
 */
export async function updateItemLists(itemId: string, listIds: string[]): Promise<void> {
  const client = await getClient();
  await client.request(UPDATE_ITEM_LISTS, { input: { itemId, listIds } });
}

/** 取消星标。取消后该仓库也会从所有 Lists 中消失。 */
export async function removeStar(repoId: string): Promise<void> {
  const client = await getClient();
  await client.request(REMOVE_STAR, { input: { starrableId: repoId } });
}