import type { Folder } from "@/lib/db/types";

export interface FolderTreeNode {
  folder: Folder;
  children: FolderTreeNode[];
  depth: number;
}

export function buildFolderTree(folders: Folder[]): FolderTreeNode[] {
  const childrenByParent = new Map<string | null, Folder[]>();

  for (const folder of folders) {
    const key = folder.parentId ?? null;
    const bucket = childrenByParent.get(key) ?? [];
    bucket.push(folder);
    childrenByParent.set(key, bucket);
  }

  const buildNodes = (parentId: string | null, depth: number): FolderTreeNode[] => {
    const items = childrenByParent.get(parentId) ?? [];
    return items.map((folder) => ({
      folder,
      depth,
      children: buildNodes(folder.id, depth + 1),
    }));
  };

  return buildNodes(null, 0);
}

export function getFolderBreadcrumbs(
  folders: Folder[],
  folderId: string | null
): Folder[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const trail: Folder[] = [];
  let cursor: string | null = folderId;
  const visited = new Set<string>();

  while (cursor !== null && !visited.has(cursor)) {
    visited.add(cursor);
    const current = byId.get(cursor);
    if (!current) break;
    trail.unshift(current);
    cursor = current.parentId;
  }

  return trail;
}

export function isDescendantOrSelf(
  folders: Folder[],
  targetId: string | null,
  sourceId: string
): boolean {
  if (targetId === null) return false;
  if (targetId === sourceId) return true;
  const byId = new Map(folders.map((f) => [f.id, f]));
  let cursor: string | null = targetId;
  const visited = new Set<string>();

  while (cursor !== null && !visited.has(cursor)) {
    visited.add(cursor);
    if (cursor === sourceId) return true;
    cursor = byId.get(cursor)?.parentId ?? null;
  }
  return false;
}

export function getSearchVisibleFolderIds(
  folders: Folder[],
  query: string
): Set<string> | null {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return null;

  const byId = new Map(folders.map((f) => [f.id, f]));
  const visible = new Set<string>();

  for (const folder of folders) {
    if (folder.name.toLowerCase().includes(trimmed)) {
      let cursor: string | null = folder.id;
      const visited = new Set<string>();
      while (cursor !== null && !visited.has(cursor)) {
        visited.add(cursor);
        visible.add(cursor);
        cursor = byId.get(cursor)?.parentId ?? null;
      }
    }
  }

  return visible;
}
