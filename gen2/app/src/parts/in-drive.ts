// Which of someone's files are in their own Google Drive. It's only asked about once they have one.
import { useMemo } from 'preact/hooks';
import { me, useRoute } from '../data.ts';

/** Each file's item, and its id there. */
export function useInDrive(): ReadonlyMap<string, string> {
  const has = !!useRoute('files.room', me.value && me.value.role !== 'guest' ? {} : null, { fresh: 60e3 }).data?.drive?.count, { data } = useRoute('drive.look', has ? {} : null, { fresh: 60e3 });
  return useMemo(() => new Map(has ? data?.files.map((f) => [f.item, f.file]) : []), [has, data]);
}
