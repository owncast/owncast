import { Meta, StoryObj } from '@storybook/nextjs';
import { http, HttpResponse } from 'msw';
import Logs from '../../pages/admin/logs';

const examples = [
  {
    level: 'info',
    time: '2026-07-01T18:00:00Z',
    message: 'Owncast v0.2.0 started. Web server is listening on port 8080.',
  },
  {
    level: 'warning',
    time: '2026-07-01T18:05:12Z',
    message: 'The stream is using a video codec that some devices may not support.',
  },
  {
    level: 'error',
    time: '2026-07-01T18:07:45Z',
    message: 'Unable to connect to the directory at https://directory.owncast.online.',
  },
];

const logs = Array.from({ length: 23 }, (_, index) => ({
  ...examples[index % examples.length],
  time: new Date(Date.UTC(2026, 6, 1, 18, 30 - index)).toISOString(),
}));

const meta = {
  title: 'owncast/Admin/Pages/Logs',
  component: Logs,
  parameters: {
    msw: {
      handlers: [
        http.get('*/api/admin/logs', ({ request }) => {
          const { searchParams } = new URL(request.url);
          const offset = Number(searchParams.get('offset'));
          const limit = Number(searchParams.get('limit') ?? 50);
          return HttpResponse.json({
            total: logs.length,
            results: logs.slice(offset, offset + limit),
          });
        }),
      ],
    },
  },
} satisfies Meta<typeof Logs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
