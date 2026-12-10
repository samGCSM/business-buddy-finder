import { describe, expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { getUsers } from './userService';

const user = (id: number) => ({ id, email: `${id}@example.test`, full_name: `Person ${id}`, type: 'user', lastLogin: null, totalSearches: 0, savedSearches: 99, salesforce_user_id: id === 11 ? '005PH000005No9JYAS' : null });
const stats = (id: number, total: number) => ({ id, total_prospects: total, searches_last_30_days: 2, total_saved_searches: 3 });
function clientFor(users: unknown[], totals: unknown[], error: unknown = null, calls: string[] = []) {
  return { from(table: string) {
    calls.push(table);
    return { select() { return { abortSignal() { return this; }, then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
      return Promise.resolve({ data: table === 'users' ? users : totals, error: table === 'users' ? null : error }).then(resolve, reject);
    } }; } };
  } } as unknown as Parameters<typeof getUsers>[1];
}

describe('Users prospect totals', () => {
  test('matches counts by ID, not row order, and keeps Salesforce IDs', async () => {
    const loaded = await getUsers(undefined, clientFor([user(11), user(9)], [stats(9, 178), stats(11, 63)]));
    expect(loaded.map(u => u.stats?.total_prospects)).toEqual([63, 178]);
    expect(loaded[0].salesforce_user_id).toBe('005PH000005No9JYAS');
    expect(loaded[0].savedSearches).toBe(3);
    expect(loaded[0].stats?.searches_last_30_days).toBe(2);
  });
  test('repeated loading keeps totals, including after adding someone', async () => {
    const first = await getUsers(undefined, clientFor([user(11)], [stats(11, 63)]));
    const afterAdd = await getUsers(undefined, clientFor([user(11), user(20)], [stats(20, 0), stats(11, 63)]));
    expect(first[0].stats?.total_prospects).toBe(63);
    expect(afterAdd.map(u => u.stats?.total_prospects)).toEqual([63, 0]);
  });
  test('reassignment refresh uses updated recipient totals', async () => {
    const loaded = await getUsers(undefined, clientFor([user(5), user(11)], [stats(5, 306), stats(11, 63)]));
    expect(loaded.map(u => [u.id, u.stats?.total_prospects])).toEqual([[5, 306], [11, 63]]);
  });
  test('counts above 1000 come from aggregates, not prospect downloads', async () => {
    const calls: string[] = [];
    const loaded = await getUsers(undefined, clientFor([user(1)], [stats(1, 2501)], null, calls));
    expect(loaded[0].stats?.total_prospects).toBe(2501);
    expect(calls).toEqual(['users', 'user_stats']);
  });
  test('missing statistics fail rather than inventing zero', async () => {
    await expect(getUsers(undefined, clientFor([user(11)], []))).rejects.toThrow('statistics are unavailable');
  });
  test('a failed statistics refresh preserves successful query data', async () => {
    const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const queryKey = ['users-with-stats', 1];
    await query.fetchQuery({ queryKey, queryFn: () => getUsers(undefined, clientFor([user(11)], [stats(11, 63)])) });
    await expect(query.fetchQuery({ queryKey, queryFn: () => getUsers(undefined, clientFor([user(11)], [], new Error('Cannot load totals'))) })).rejects.toThrow('Cannot load totals');
    expect(query.getQueryData<any[]>(queryKey)?.[0].stats.total_prospects).toBe(63);
    query.clear();
  });
  test('a cancelled older response cannot overwrite a newer refresh', async () => {
    const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const queryKey = ['users-with-stats', 1];
    query.setQueryData(queryKey, [{ id: 5, stats: stats(5, 101) }]);
    let release!: (value: any[]) => void;
    const old = query.fetchQuery({ queryKey, queryFn: ({ signal }) => {
      void signal; // consumes the signal, as the real getUsers loader does
      return new Promise<any[]>(resolve => { release = resolve; });
    } }).catch(() => undefined);
    await query.cancelQueries({ queryKey });
    await query.fetchQuery({ queryKey, queryFn: () => getUsers(undefined, clientFor([user(5)], [stats(5, 306)])) });
    release([{ id: 5, stats: stats(5, 101) }]);
    await old;
    expect(query.getQueryData<any[]>(queryKey)?.[0].stats.total_prospects).toBe(306);
    query.clear();
  });
});
