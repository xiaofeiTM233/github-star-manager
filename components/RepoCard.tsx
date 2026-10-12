import { Star } from 'lucide-react';
import ListMenu from './ListMenu';
import { languageColor } from '../lib/languages';
import type { StarredRepo, UserList } from '../lib/github';

interface RepoCardProps {
  repo: StarredRepo;
  lists: UserList[];
  memberListIds: string[];
  listNameById: Map<string, string>;
  busy: boolean;
  onToggle: (listId: string) => void;
}

export default function RepoCard({
  repo,
  lists,
  memberListIds,
  listNameById,
  busy,
  onToggle,
}: RepoCardProps) {
  const badges = memberListIds
    .map((id) => listNameById.get(id))
    .filter((n): n is string => !!n);

  return (
    <div className="flex flex-col rounded-lg border border-neutral-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <a
          href={repo.url}
          target="_blank"
          rel="noreferrer"
          className="truncate text-sm font-semibold text-sky-700 hover:underline"
          title={repo.nameWithOwner}
        >
          {repo.nameWithOwner}
        </a>
        <ListMenu
          lists={lists}
          memberListIds={memberListIds}
          busy={busy}
          onToggle={onToggle}
        />
      </div>

      {repo.description && (
        <p className="mt-1 line-clamp-2 text-xs leading-5 text-neutral-600">{repo.description}</p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
        {repo.primaryLanguage && (
          <span className="inline-flex items-center gap-1">
            <span className="lang-dot" style={{ backgroundColor: languageColor(repo.primaryLanguage.name) }} />
            {repo.primaryLanguage.name}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <Star size={11} />
          {repo.stargazerCount.toLocaleString()}
        </span>
        <span>星标于 {new Date(repo.starredAt).toLocaleDateString('zh-CN')}</span>
      </div>

      {badges.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {badges.map((name) => (
            <span
              key={name}
              className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-600"
            >
              {name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
