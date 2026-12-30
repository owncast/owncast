import { act, render } from '@testing-library/react';
import { Table } from 'antd';
import type { TableProps } from 'antd';
import { LogTable, LogEntry, LogPage } from '../components/admin/LogTable';
import { fetchData } from '../utils/apis';

jest.mock('../utils/apis', () => ({ fetchData: jest.fn() }));
jest.mock('next-export-i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('antd', () => ({
  Table: jest.fn(() => null),
  Typography: { Title: 'h1' },
}));

const getPage = jest.mocked(fetchData);
const entries = Array.from({ length: 31 }, (_, index) => ({
  time: new Date(Date.UTC(2026, 6, 1, 18, 30 - index)).toISOString(),
  message: String(index),
  level: index < 20 ? 'info' : 'warning',
}));

function table(): TableProps<LogEntry> {
  return jest.mocked(Table).mock.calls.at(-1)[0] as TableProps<LogEntry>;
}

async function changePage(current: number, pageSize = 20) {
  await act(async () => {
    table().onChange(
      { current, pageSize },
      {},
      { order: 'descend' },
      { action: 'paginate', currentDataSource: [] },
    );
  });
}

async function mount(endpoint = 'logs', size = 20) {
  const view = render(
    <LogTable endpoint={endpoint} initialPageSize={size} refreshInterval={5000} />,
  );
  await act(async () => {});
  return view;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  getPage.mockImplementation(async (url: string) => {
    const query = new URL(url, 'http://localhost').searchParams;
    const offset = Number(query.get('offset'));
    return {
      total: entries.length,
      results: entries.slice(offset, offset + Number(query.get('limit'))),
    };
  });
});

afterEach(() => {
  jest.useRealTimers();
});

test.each([
  ['logs', 20],
  ['logs/warnings', 5],
] as const)('pages and polls %s once per interval', async (endpoint, size) => {
  const view = await mount(endpoint, size);
  expect(getPage).toHaveBeenCalledWith(`${endpoint}?offset=0&limit=${size}`);
  await changePage(2, size);
  expect(table().pagination).toMatchObject({ current: 2, total: 31, pageSize: size });
  expect(table().dataSource[0]).toEqual(entries[size]);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5000);
  });
  expect(getPage).toHaveBeenCalledTimes(3);
  expect(getPage).toHaveBeenLastCalledWith(`${endpoint}?offset=${size}&limit=${size}`);
  await changePage(2, 10);
  expect(getPage).toHaveBeenLastCalledWith(`${endpoint}?offset=0&limit=10`);
  view.unmount();
  expect(jest.getTimerCount()).toBe(0);
});

test('filters and sorts across pages, then restores server pagination', async () => {
  await mount('logs', 5);
  const change = async (
    action: 'filter' | 'sort' | 'paginate',
    level: string[],
    order: 'ascend' | 'descend',
    current = 1,
  ) => {
    await act(async () => {
      table().onChange(
        { current, pageSize: 5 },
        { level },
        { order },
        { action, currentDataSource: [] },
      );
    });
  };
  await change('filter', ['warning'], 'descend');
  expect(getPage).toHaveBeenLastCalledWith('logs?offset=0&limit=500');
  expect(table().pagination).toMatchObject({ total: 11 });
  expect(table().dataSource[0]).toEqual(entries[20]);
  await change('paginate', ['warning'], 'descend', 2);
  expect(table().pagination).toMatchObject({ current: 2 });
  await change('sort', ['warning'], 'ascend');
  expect(table().dataSource[0]).toEqual(entries[30]);
  await change('filter', [], 'ascend');
  expect(table().pagination).toMatchObject({ total: 31 });
  expect(getPage).toHaveBeenCalledTimes(2);
  await change('sort', [], 'descend');
  expect(getPage).toHaveBeenLastCalledWith('logs?offset=0&limit=5');
});

test('ignores late responses and returns to the last available page', async () => {
  await mount('logs', 10);
  let resolvePage: (page: LogPage) => void;
  getPage.mockReturnValueOnce(
    new Promise<LogPage>(resolve => {
      resolvePage = resolve;
    }),
  );
  await changePage(2, 10);
  expect(table().dataSource).toEqual([]);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5000);
  });
  expect(getPage).toHaveBeenCalledTimes(2);
  await changePage(3, 10);
  await act(async () => {
    resolvePage({ total: 31, results: entries.slice(10, 20) });
  });
  expect(table().dataSource[0]).toEqual(entries[20]);
  getPage
    .mockResolvedValueOnce({ total: 12, results: [] })
    .mockResolvedValueOnce({ total: 12, results: entries.slice(10, 12) });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5000);
  });
  expect(getPage).toHaveBeenLastCalledWith('logs?offset=10&limit=10');
  expect(table().pagination).toMatchObject({ current: 2, total: 12 });
});
