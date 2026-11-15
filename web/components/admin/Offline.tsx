import { useTranslation } from 'next-export-i18n';
import { Card, Col, Row, Typography } from 'antd';
import Link from 'next/link';
import { FC, useContext } from 'react';
import dynamic from 'next/dynamic';
import { LogTable } from './LogTable';
import { OwncastLogo } from '../common/OwncastLogo/OwncastLogo';
import { NewsFeed } from './NewsFeed';
import { ConfigDetails } from '../../types/config-section';
import { ServerStatusContext } from '../../utils/server-status-context';
import { Localization } from '../../types/localization';
import { Translation } from '../ui/Translation/Translation';

const { Paragraph, Text } = Typography;

const { Title } = Typography;
const { Meta } = Card;

// Lazy loaded components

const BookTwoTone = dynamic(() => import('@ant-design/icons/BookTwoTone'), {
  ssr: false,
});

const MessageTwoTone = dynamic(() => import('@ant-design/icons/MessageTwoTone'), {
  ssr: false,
});

const PlaySquareTwoTone = dynamic(() => import('@ant-design/icons/PlaySquareTwoTone'), {
  ssr: false,
});

const ProfileTwoTone = dynamic(() => import('@ant-design/icons/ProfileTwoTone'), {
  ssr: false,
});

function generateStreamURL(serverURL, rtmpServerPort) {
  return `rtmp://${serverURL.replace(/(^\w+:|^)\/\//, '')}:${rtmpServerPort}/live`;
}

export type OfflineProps = {
  logs: any[];
  config: ConfigDetails;
};

export const Offline: FC<OfflineProps> = ({ logs = [], config }) => {
  const serverStatusData = useContext(ServerStatusContext);

  const { t } = useTranslation();
  const { serverConfig } = serverStatusData || {};
  const { rtmpServerPort, streamKeyOverridden } = serverConfig;
  const instanceUrl = global.window?.location.hostname || '';

  let rtmpURL;
  if (instanceUrl && rtmpServerPort) {
    rtmpURL = generateStreamURL(instanceUrl, rtmpServerPort);
  }

  const data = [
    {
      icon: <BookTwoTone twoToneColor="#6f42c1" />,
      title: t(Localization.Admin.Offline.broadcastingTitle),
      content: (
        <div>
          <a
            href="https://owncast.online/docs/broadcasting/?source=admin"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t(Localization.Admin.Offline.broadcastingLink)}
          </a>
          <div className="stream-info-container">
            <Text strong className="stream-info-label">
              {t(Localization.Admin.Offline.streamingUrl)}
            </Text>
            {rtmpURL && (
              <Paragraph className="stream-info-box" copyable>
                {rtmpURL}
              </Paragraph>
            )}
            <Text strong className="stream-info-label">
              {t(Localization.Admin.Offline.streamingKeys)}
            </Text>
            <Text strong className="stream-info-box">
              {!streamKeyOverridden ? (
                <Link href="/admin/config/server">
                  {' '}
                  {t(Localization.Admin.Offline.viewStreamKeys)}{' '}
                </Link>
              ) : (
                <span style={{ paddingLeft: '10px', fontWeight: 'normal' }}>
                  {t(Localization.Admin.Offline.streamKeyOverridden)}
                </span>
              )}
            </Text>
          </div>
        </div>
      ),
    },
    {
      icon: <PlaySquareTwoTone twoToneColor="#f9826c" />,
      title: t(Localization.Admin.Offline.embedTitle),
      content: (
        <div>
          <a
            href="https://owncast.online/docs/embed?source=admin"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t(Localization.Admin.Offline.embedLink)}
          </a>
        </div>
      ),
    },
  ];

  if (!config?.chatDisabled) {
    data.push({
      icon: <MessageTwoTone twoToneColor="#0366d6" />,
      title: t(Localization.Admin.Offline.chatDisabledTitle),
      content: <span>{t(Localization.Admin.Offline.chatDisabledDescription)}</span>,
    });
  }

  if (!config?.yp?.enabled) {
    data.push({
      icon: <ProfileTwoTone twoToneColor="#D18BFE" />,
      title: t(Localization.Admin.Offline.directoryTitle),
      content: (
        <div>
          {t(Localization.Admin.Offline.directoryDescription)}{' '}
          <Link href="/admin/config/general/">{t(Localization.Admin.Offline.directoryLink)}</Link>
        </div>
      ),
    });
  }

  if (!config?.federation?.enabled) {
    data.push({
      icon: <img alt="fediverse" width="20px" src="/img/fediverse-color.png" />,
      title: t(Localization.Admin.Offline.fediverseTitle),
      content: (
        <div>
          <Translation translationKey={Localization.Admin.Offline.fediverseDescription} />
        </div>
      ),
    });
  }

  return (
    <>
      <Row>
        <Col span={12} offset={6}>
          <div className="offline-intro">
            <span className="logo">
              <OwncastLogo variant="simple" />
            </span>
            <div>
              <Title level={2}>{t(Localization.Admin.Offline.noStreamActive)}</Title>
              <p>{t(Localization.Admin.Offline.startOne)}</p>
            </div>
          </div>
        </Col>
      </Row>
      <Row gutter={[16, 16]} className="offline-content">
        <Col span={12} xs={24} sm={24} md={24} lg={12} className="list-section">
          {data.map(item => (
            <Card key={item.title} size="small" bordered={false}>
              <Meta avatar={item.icon} title={item.title} description={item.content} />
            </Card>
          ))}
        </Col>
        <Col span={12} xs={24} sm={24} md={24} lg={12}>
          <NewsFeed />
        </Col>
      </Row>
      <LogTable logs={logs} initialPageSize={5} />
    </>
  );
};
