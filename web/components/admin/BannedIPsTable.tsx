import { Table, Button } from 'antd';
import { SortOrder } from 'antd/lib/table/interface';
import { format } from 'date-fns';
import { FC } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from 'next-export-i18n';
import { User } from '../../types/chat';
import { BANNED_IP_REMOVE, fetchData } from '../../utils/apis';
import { Localization } from '../../types/localization';

// Lazy loaded components

const StopTwoTone = dynamic(() => import('@ant-design/icons/StopTwoTone'), {
  ssr: false,
});

function formatDisplayDate(date: string | Date) {
  return format(new Date(date), 'MMM d H:mma');
}

async function removeIPAddressBan(ipAddress: String) {
  try {
    await fetchData(BANNED_IP_REMOVE, {
      data: { value: ipAddress },
      method: 'POST',
      auth: true,
    });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error(e);
  }
}

export type UserTableProps = {
  data: User[];
};

export const BannedIPsTable: FC<UserTableProps> = ({ data }) => {
  const { t } = useTranslation();
  const columns = [
    {
      title: t(Localization.Admin.BannedIPsTable.columnIpAddress),
      dataIndex: 'ipAddress',
      key: 'ipAddress',
    },
    {
      title: t(Localization.Admin.BannedIPsTable.columnReason),
      dataIndex: 'notes',
      key: 'notes',
    },
    {
      title: t(Localization.Admin.BannedIPsTable.columnCreated),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: Date) => formatDisplayDate(date),
      sorter: (a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      sortDirections: ['descend', 'ascend'] as SortOrder[],
    },
    {
      title: '',
      key: 'block',
      className: 'actions-col',
      render: (_, ip) => (
        <Button
          title={t(Localization.Admin.BannedIPsTable.removeBan)}
          onClick={() => removeIPAddressBan(ip.ipAddress)}
          icon={<StopTwoTone twoToneColor="#ff4d4f" />}
          className="block-user-button"
        />
      ),
    },
  ];

  return (
    <Table
      pagination={{ hideOnSinglePage: true }}
      className="table-container"
      columns={columns}
      dataSource={data}
      size="large"
      rowKey="ipAddress"
    />
  );
};
