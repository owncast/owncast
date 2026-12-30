import type { Meta, StoryObj } from '@storybook/nextjs';
import { http, HttpResponse } from 'msw';
import { LogTable } from './LogTable';
import { LOGS_ALL, LOGS_WARN } from '../../utils/apis';

const logs = Array.from({ length: 23 }, (_, index) => ({
  time: new Date(Date.UTC(2026, 6, 1, 18, 30 - index)).toISOString(),
  level: ['info', 'warning', 'error'][index % 3],
  message: `Log entry ${23 - index}`,
}));

function pageHandler(path: string, entries: typeof logs) {
  return http.get(path, ({ request }) => {
    const { searchParams } = new URL(request.url);
    const offset = Number(searchParams.get('offset'));
    const limit = Number(searchParams.get('limit') ?? 50);
    return HttpResponse.json({
      total: entries.length,
      results: entries.slice(offset, offset + limit),
    });
  });
}

const meta = {
  title: 'owncast/Admin/LogTable',
  component: LogTable,
  args: { endpoint: LOGS_ALL, initialPageSize: 5, refreshInterval: 15000 },
  parameters: {
    msw: {
      handlers: [
        pageHandler('*/api/admin/logs', logs),
        pageHandler(
          '*/api/admin/logs/warnings',
          logs.filter(entry => entry.level !== 'info'),
        ),
      ],
    },
  },
} satisfies Meta<typeof LogTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {};
export const Warnings: Story = { args: { endpoint: LOGS_WARN } };
export const Empty: Story = {
  parameters: { msw: { handlers: [pageHandler('*/api/admin/logs', [])] } },
};
export const LoadError: Story = {
  parameters: {
    msw: {
      handlers: [http.get('*/api/admin/logs', () => new HttpResponse(null, { status: 503 }))],
    },
  },
};
