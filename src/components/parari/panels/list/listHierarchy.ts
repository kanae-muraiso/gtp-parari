// 2026-12-22 JST — optional ITEM levels, shared structure and pure editor operations.
export const MAX_LIST_LEVEL = 2;
export type ListLevel = 0 | 1 | 2;
export type ListRow<T = string> = { text: T; level: ListLevel };
export type ListTreeNode<T> = { text: T; children: ListTreeNode<T>[] };

export function readListItemHeader(line: string): { inlineValue: string; level: ListLevel } | null {
  const match = line.match(/^\s*[\[\{]ITEM(?:\s+level=([^\s\]\}]+))?[\]\}]\s*(.*)$/i);
  if (!match) return null;
  const level = match[1] === "1" ? 1 : match[1] === "2" ? 2 : 0;
  return { inlineValue: match[2] ?? "", level };
}

// First entry is top-level; no skipped parents; invalid values default to 0.
export function normalizeListLevels(levels: readonly unknown[] | undefined, count: number): ListLevel[] {
  const result: ListLevel[] = [];
  for (let i = 0; i < count; i++) {
    const value = levels?.[i];
    const requested = value === 1 || value === 2 ? value : 0;
    result.push(Math.min(requested, i === 0 ? 0 : result[i-1] + 1) as ListLevel);
  }
  return result;
}
export function optionalListLevels(levels: readonly unknown[] | undefined, count: number): ListLevel[] | undefined {
  const normalized = normalizeListLevels(levels, count);
  return normalized.some(Boolean) ? normalized : undefined;
}
export function buildListTree<T>(items: readonly T[], levels?: readonly unknown[]): ListTreeNode<T>[] {
  const normalized = normalizeListLevels(levels, items.length);
  const roots: ListTreeNode<T>[] = [], parents: ListTreeNode<T>[] = [];
  items.forEach((text, i) => {
    const level = normalized[i], node: ListTreeNode<T> = { text, children: [] };
    if (level === 0) roots.push(node); else parents[level-1].children.push(node);
    parents[level] = node;
    parents.length = level + 1;
  });
  return roots;
}
export function listSiblingNumbers(rows: readonly ListRow[]): number[] {
  const counters = [0,0,0];
  return rows.map(row => {
    counters[row.level] += 1;
    for (let i = row.level+1; i < counters.length; i++) counters[i]=0;
    return counters[row.level];
  });
}
export function subtreeEnd(rows: readonly ListRow[], index: number): number {
  let end = index+1;
  while(end < rows.length && rows[end].level > rows[index].level) end++;
  return end;
}
export function siblingIndex(rows: readonly ListRow[], index: number, dir: "up"|"down"): number {
  const row = rows[index]; if (!row) return -1;
  if (dir === "down") {
    const next = subtreeEnd(rows,index);
    return rows[next]?.level === row.level ? next : -1;
  }
  let previous = index-1;
  while (previous >= 0 && rows[previous].level > row.level) previous--;
  return rows[previous]?.level === row.level ? previous : -1;
}
export function moveListSubtree<T extends ListRow>(rows: T[], from: number, to: number, after: boolean): T[] {
  if(!rows[from] || !rows[to]) return rows;
  const end=subtreeEnd(rows,from);
  if(to>=from && to<end) return rows;
  const delta=rows[to].level-rows[from].level;
  const moving=rows.slice(from,end);
  if(moving.some(row=>row.level+delta<0 || row.level+delta>MAX_LIST_LEVEL)) return rows;
  const boundary=after?subtreeEnd(rows,to):to;
  // A target ancestor can have its subtree moved after this source only when
  // the destination is outside the moving group, not between its descendants.
  if(boundary>from&&boundary<end) return rows;
  const remaining=[...rows.slice(0,from),...rows.slice(end)];
  const insertion=boundary>=end?boundary-moving.length:boundary;
  remaining.splice(insertion,0,...moving.map(row=>({...row,level:(row.level+delta) as ListLevel})));
  return remaining;
}
export function indentListSubtree<T extends ListRow>(rows: T[], index: number, delta: 1|-1): T[] {
  const row=rows[index]; if(!row)return rows;
  const end=subtreeEnd(rows,index), moving=rows.slice(index,end);
  if(delta===1){
    const previous=siblingIndex(rows,index,"up");
    if(previous<0 || !rows[previous].text.trim() || moving.some(item=>item.level===MAX_LIST_LEVEL))return rows;
    return rows.map((item,i)=>i>=index&&i<end?{...item,level:(item.level+1) as ListLevel}:item);
  }
  if(row.level===0)return rows;
  // Outdent after the old parent's remaining subtree, preserving its children.
  let parent=index-1;while(parent>=0&&rows[parent].level>=row.level)parent--;
  if(parent<0)return rows;
  return moveListSubtree(rows,index,parent,true);
}
export function deleteListRow<T extends ListRow>(rows: T[], index: number): T[] {
  if(!rows[index])return rows;
  const end=subtreeEnd(rows,index);
  // Removing a parent never deletes its children: promote them one level.
  return rows.flatMap((row,i)=>i===index?[]:[i>index&&i<end?{...row,level:(row.level-1) as ListLevel}:row]);
}
export const MAX_BULK_LIST_ROWS=500;
export const MAX_BULK_LIST_CHARS=50000;
export function parseBulkListLines(value: string): string[] | null {
  if(value.length>MAX_BULK_LIST_CHARS)return null;
  const lines=value.replace(/\r\n?/g,"\n").split("\n").map(line=>line.trim()).filter(Boolean);
  if(!lines.length||lines.length>MAX_BULK_LIST_ROWS)return null;
  // Do not interpret pasted structural tags as new panels or ITEM boundaries.
  const items = lines.map(line => line.replace(/^(?:[-*•]\s+|・\s*)/, "")).filter(Boolean);
  if (!items.length || items.some(line => /^[\[\{]\/?[A-Za-z][A-Za-z0-9_]*(?=[:\s\]\}])/.test(line))) return null;
  return items;
}
