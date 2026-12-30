import { FC, useEffect, useState } from 'react';
import { Alert, Table, Tag, Typography } from 'antd';
import { ErrorBoundary, getErrorMessage } from 'react-error-boundary';
import Linkify from 'react-linkify';
import type { TableProps } from 'antd';
import { fetchData } from '../../utils/apis';
import { format } from 'date-fns';
import { useTranslation } from 'next-export-i18n';
import { Localization } from '../../types/localization';
import { ComponentError } from '../ui/ComponentError/ComponentError';
import Translation from '../ui/Translation/Translation';

const { Title } = Typography;

function renderColumnLevel(text, entry) {
  let color = 'black';

  if (entry.level === 'warning') {
    color = 'orange';
  } else if (entry.level === 'error') {
    color = 'red';
  }

  return <Tag color={color}>{text}</Tag>;
}

export type LogEntry = {
  time: string;
  level: string;
  message: string;
};

export type LogPage = {
  total: number;
  results: LogEntry[];
};

export type LogTableProps = {
  endpoint: string;
  initialPageSize: number;
  refreshInterval: number;
};

const LOG_WINDOW_SIZE = 500;

// Go omits trailing zeros from RFC3339Nano fractions. Date.parse only keeps milliseconds.
function fractionalNanoseconds(time: string) {
  const fraction = time.match(/\.(\d+)/)?.[1] ?? '';
  return Number(fraction.padEnd(9, '0'));
}

function compareLogTimes(a: LogEntry, b: LogEntry) {
  const milliseconds = Date.parse(a.time) - Date.parse(b.time);
  return milliseconds || fractionalNanoseconds(a.time) - fractionalNanoseconds(b.time);
}

function useLogPage(url: string, refreshInterval: number) {
  const [page, setPage] = useState<LogPage & { url: string }>();
  const [failedUrl, setFailedUrl] = useState<string>();

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const refresh = async () => {
      try {
        const response = await fetchData<LogPage>(url);
        if (active) {
          setPage({ ...response, url });
          setFailedUrl(undefined);
        }
      } catch (error) {
        if (active) setFailedUrl(url);
        console.error('Failed to fetch logs', error);
      } finally {
        if (active) timer = setTimeout(refresh, refreshInterval);
      }
    };

    refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [url, refreshInterval]);

  return { page, failed: failedUrl === url };
}

const LogTableContent: FC<LogTableProps> = ({ endpoint, initialPageSize, refreshInterval }) => {
  const { t } = useTranslation();
  const [current, setCurrent] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [levels, setLevels] = useState<string[]>([]);
  const [ascending, setAscending] = useState(false);

  // The API only pages newest-first. Filtering or reversing that order
  // needs the whole retained window so matches on other pages are included.
  const local = levels.length > 0 || ascending;
  const offset = local ? 0 : (current - 1) * pageSize;
  const limit = local ? LOG_WINDOW_SIZE : pageSize;
  const url = `${endpoint}?offset=${offset}&limit=${limit}`;
  const { page, failed } = useLogPage(url, refreshInterval);
  const loading = page?.url !== url;
  const entries = loading ? [] : page.results;
  const logs = levels.length ? entries.filter(entry => levels.includes(entry.level)) : entries;
  const total = local && !loading ? logs.length : (page?.total ?? 0);

  useEffect(() => {
    if (!loading) {
      const last = Math.max(1, Math.ceil(total / pageSize));
      setCurrent(previous => Math.min(previous, last));
    }
  }, [loading, total, pageSize]);

  const handleTableChange: TableProps<LogEntry>['onChange'] = (
    pagination,
    filters,
    sorter,
    extra,
  ) => {
    const size = pagination.pageSize ?? pageSize;
    setPageSize(size);
    setCurrent(extra.action === 'paginate' && size === pageSize ? (pagination.current ?? 1) : 1);
    setLevels((filters.level ?? []).map(String));
    setAscending(!Array.isArray(sorter) && sorter.order === 'ascend');
  };

  if (loading && failed) {
    return (
      <Alert
        type="error"
        showIcon
        title={
          <Translation
            translationKey={Localization.Admin.LogTable.loadError}
            defaultText="Could not load logs. Retrying automatically."
          />
        }
      />
    );
  }

  if (!page?.total) return null;

  const columns: TableProps<LogEntry>['columns'] = [
    {
      title: t(Localization.Admin.LogTable.level),
      dataIndex: 'level',
      key: 'level',
      filters: [
        {
          text: t(Localization.Admin.LogTable.info),
          value: 'info',
        },
        {
          text: t(Localization.Admin.LogTable.warning),
          value: 'warning',
        },
        {
          text: t(Localization.Admin.LogTable.error),
          value: 'error',
        },
      ],
      filteredValue: levels,
      render: renderColumnLevel,
    },
    {
      title: t(Localization.Admin.LogTable.timestamp),
      dataIndex: 'time',
      key: 'time',
      render: (timestamp: string) => {
        const dateObject = new Date(timestamp);
        return format(dateObject, 'p P');
      },
      sorter: true,
      sortDirections: ['descend', 'ascend', 'descend'],
      sortOrder: ascending ? 'ascend' : 'descend',
    },

    {
      title: t(Localization.Admin.LogTable.message),
      dataIndex: 'message',
      key: 'message',
      render: (message: string) => <Linkify>{message}</Linkify>,
    },
  ];

  return (
    <div className="logs-section">
      <Title>{t(Localization.Admin.LogTable.logs)}</Title>
      <Table
        size="middle"
        loading={loading}
        dataSource={ascending ? [...logs].sort(compareLogTimes) : logs}
        columns={columns}
        rowKey={row => row.time}
        pagination={{
          current,
          total,
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: [5, 10, 20, 50, 100],
        }}
        onChange={handleTableChange}
      />
    </div>
  );
};

export const LogTable: FC<LogTableProps> = props => (
  <ErrorBoundary
    fallbackRender={({ error, resetErrorBoundary }) => (
      <ComponentError
        componentName="LogTable"
        message={getErrorMessage(error)}
        retryFunction={resetErrorBoundary}
      />
    )}
  >
    <LogTableContent {...props} />
  </ErrorBoundary>
);
