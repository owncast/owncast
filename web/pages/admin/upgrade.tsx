import { useState, useEffect, ReactElement } from 'react';
import ReactMarkdown from 'react-markdown';
import { useTranslation } from 'next-export-i18n';
import { Table, Typography } from 'antd';
import { getGithubRelease } from '../../utils/apis';

import { AdminLayout } from '../../components/layouts/AdminLayout';
import { Localization } from '../../types/localization';

const { Title } = Typography;

const AssetTable = assets => {
  const { t } = useTranslation();
  const data = Object.values(assets) as object[];

  const columns = [
    {
      title: t(Localization.Admin.Upgrade.columnName),
      dataIndex: 'name',
      key: 'name',
      render: (text, entry) => <a href={entry.browser_download_url}>{text}</a>,
    },
    {
      title: t(Localization.Admin.Upgrade.columnSize),
      dataIndex: 'size',
      key: 'size',
      render: text =>
        t(Localization.Admin.Upgrade.sizeMegabytes, { size: (text / 1024 / 1024).toFixed(2) }),
    },
  ];

  return (
    <Table
      dataSource={data}
      columns={columns}
      rowKey={record => record.id}
      size="large"
      pagination={false}
    />
  );
};

const Logs = () => {
  const { t } = useTranslation();
  const [release, setRelease] = useState({
    html_url: '',
    name: '',
    created_at: null,
    body: '',
    assets: [],
  });

  const getRelease = async () => {
    try {
      const result = await getGithubRelease();
      setRelease(result);
    } catch (error) {
      console.log('==== error', error);
    }
  };

  useEffect(() => {
    getRelease();
  }, []);

  if (!release) {
    return null;
  }

  return (
    <div className="upgrade-page">
      <Title level={2}>
        <a href={release.html_url}>{release.name}</a>
      </Title>
      <Title level={5}>{new Date(release.created_at).toDateString()}</Title>
      <ReactMarkdown>{release.body}</ReactMarkdown>
      <h3>{t(Localization.Admin.Upgrade.downloads)}</h3>
      <AssetTable {...release.assets} />
    </div>
  );
};

Logs.getLayout = function getLayout(page: ReactElement) {
  return <AdminLayout page={page} />;
};

export default Logs;
