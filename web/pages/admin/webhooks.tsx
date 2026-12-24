/* eslint-disable react/destructuring-assignment */
import {
  Button,
  Checkbox,
  Col,
  Input,
  Modal,
  Row,
  Space,
  Table,
  Tag,
  Typography,
  Tooltip,
  message,
} from 'antd';
import dynamic from 'next/dynamic';
import { EyeOutlined } from '@ant-design/icons';
import { ReactElement, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'next-export-i18n';
import { CREATE_WEBHOOK, DELETE_WEBHOOK, fetchData, WEBHOOKS } from '../../utils/apis';
import { isValidUrl, DEFAULT_TEXTFIELD_URL_PATTERN } from '../../utils/validators';
import { Localization } from '../../types/localization';
import { Translation } from '../../components/ui/Translation/Translation';

import { AdminLayout } from '../../components/layouts/AdminLayout';
import { ServerStatusContext } from '../../utils/server-status-context';
import { TextField, TEXTFIELD_TYPE_PASSWORD } from '../../components/admin/TextField';

const { Title, Paragraph } = Typography;

// Lazy loaded components

const DeleteOutlined = dynamic(() => import('@ant-design/icons/DeleteOutlined'), {
  ssr: false,
});

const availableEvents = {
  CHAT: {
    name: Localization.Admin.Webhooks.chatMessages,
    description: Localization.Admin.Webhooks.chatMessagesDescription,
    color: 'purple',
  },
  USER_JOINED: {
    name: Localization.Admin.Webhooks.userJoined,
    description: Localization.Admin.Webhooks.userJoinedDescription,
    color: 'green',
  },
  USER_PARTED: {
    name: Localization.Admin.Webhooks.userParted,
    description: Localization.Admin.Webhooks.userPartedDescription,
    color: 'green',
  },
  FEDIVERSE_ENGAGEMENT_FOLLOW: {
    name: Localization.Admin.Webhooks.newFollower,
    description: Localization.Admin.Webhooks.newFollowerDescription,
    color: 'green',
  },
  NAME_CHANGE: {
    name: Localization.Admin.Webhooks.userNameChanged,
    description: Localization.Admin.Webhooks.userNameChangedDescription,
    color: 'blue',
  },
  'VISIBILITY-UPDATE': {
    name: Localization.Admin.Webhooks.messageVisibilityChanged,
    description: Localization.Admin.Webhooks.messageVisibilityChangedDescription,
    color: 'red',
  },
  STREAM_STARTED: {
    name: Localization.Admin.Webhooks.streamStarted,
    description: Localization.Admin.Webhooks.streamStartedDescription,
    color: 'orange',
  },
  STREAM_STOPPED: {
    name: Localization.Admin.Webhooks.streamStopped,
    description: Localization.Admin.Webhooks.streamStoppedDescription,
    color: 'cyan',
  },
  STREAM_TITLE_UPDATED: {
    name: Localization.Admin.Webhooks.streamTitleUpdated,
    description: Localization.Admin.Webhooks.streamTitleUpdatedDescription,
    color: 'yellow',
  },
};

function convertEventStringToTag(eventString: string, t: (key: string) => string) {
  if (!eventString || !availableEvents[eventString]) {
    return null;
  }

  const event = availableEvents[eventString];

  return (
    <Tooltip key={eventString} title={t(event.description)}>
      <Tag color={event.color}>{t(event.name)}</Tag>
    </Tooltip>
  );
}

export const generateRndSecret = () => {
  let defaultSecret = '';
  const s = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

  defaultSecret = Array.apply(20, Array(30))
    .map(() => s.charAt(Math.floor(Math.random() * s.length)))
    .join('');
  return defaultSecret;
};

interface Props {
  onCancel: () => void;
  onOk: (url: string, events: string[], webhookSecret: string) => void;
  open: boolean;
}

const NewWebhookModal = (props: Props) => {
  const { onOk, onCancel, open } = props;
  const { t } = useTranslation();
  const defaultWebhookSecret = generateRndSecret();

  const [selectedEvents, setSelectedEvents] = useState([]);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState(defaultWebhookSecret);

  const { serverConfig } = useContext(ServerStatusContext);

  const events = Object.keys(availableEvents).map(key => ({
    value: key,
    label: t(availableEvents[key].description),
  }));

  function onChange(checkedValues) {
    setSelectedEvents(checkedValues);
  }

  function selectAll() {
    setSelectedEvents(Object.keys(availableEvents));
  }

  function save() {
    onOk(webhookUrl, selectedEvents, webhookSecret);

    // Reset the modal
    setWebhookUrl('');
    setWebhookSecret(generateRndSecret());
    setSelectedEvents(null);
  }

  const okButtonProps = {
    disabled: selectedEvents?.length === 0 || !isValidUrl(webhookUrl) || webhookSecret.length === 0,
  };

  const checkboxes = events
    .filter(singleEvent => {
      switch (singleEvent.value) {
        case 'FEDIVERSE_ENGAGEMENT_FOLLOW':
          return serverConfig.federation.enabled;
        default:
          return true;
      }
    })
    .map(singleEvent => (
      <Col span={8} key={singleEvent.value}>
        <Checkbox value={singleEvent.value}>{singleEvent.label}</Checkbox>
      </Col>
    ));

  return (
    <Modal
      title={t(Localization.Admin.Webhooks.createNewWebhook)}
      open={open}
      onOk={save}
      onCancel={onCancel}
      okButtonProps={okButtonProps}
    >
      <div>
        <Input
          value={webhookUrl}
          placeholder={t(Localization.Admin.Webhooks.webhookUrlPlaceholder)}
          onChange={input => setWebhookUrl(input.currentTarget.value.trim())}
          type="url"
          pattern={DEFAULT_TEXTFIELD_URL_PATTERN}
        />
      </div>

      <p>
        <Translation translationKey={Localization.Admin.Webhooks.webhookSecret} />
      </p>
      <div>
        <TextField
          fieldName="webhook-secret"
          value={webhookSecret}
          placeholder="****"
          type={TEXTFIELD_TYPE_PASSWORD}
          onChange={input => setWebhookSecret(input.value.trim())}
        />
      </div>

      <p>
        <Translation translationKey={Localization.Admin.Webhooks.selectEvents} />
      </p>
      <Checkbox.Group style={{ width: '100%' }} value={selectedEvents} onChange={onChange}>
        <Row>{checkboxes}</Row>
      </Checkbox.Group>
      <p>
        <Button type="primary" onClick={selectAll}>
          <Translation translationKey={Localization.Admin.Webhooks.selectAll} />
        </Button>
      </p>
    </Modal>
  );
};

const Webhooks = () => {
  const { t } = useTranslation();
  const [webhooks, setWebhooks] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showSecretMap, setShowSecretMap] = useState({});

  function handleError(error) {
    console.error('error', error);
  }

  async function getWebhooks() {
    try {
      const result = await fetchData(WEBHOOKS);
      setWebhooks(result);
    } catch (error) {
      handleError(error);
    }
  }

  useEffect(() => {
    getWebhooks();
  }, []);

  async function handleDelete(id) {
    try {
      await fetchData(DELETE_WEBHOOK, { method: 'POST', data: { id } });
      getWebhooks();
    } catch (error) {
      handleError(error);
    }
  }

  async function handleSave(url: string, events: string[], webhookSecret: string) {
    try {
      const newHook = await fetchData(CREATE_WEBHOOK, {
        method: 'POST',
        data: { url, events, secret: webhookSecret },
      });
      setWebhooks(webhooks.concat(newHook));
    } catch (error) {
      handleError(error);
    }
  }

  const showCreateModal = () => {
    setIsModalOpen(true);
  };

  const handleModalSaveButton = (url, events, webhookSecret) => {
    setIsModalOpen(false);
    handleSave(url, events, webhookSecret);
  };

  const handleModalCancelButton = () => {
    setIsModalOpen(false);
  };

  const handleToggleShowSecret = key => {
    setShowSecretMap({
      ...showSecretMap,
      [key]: !showSecretMap[key],
    });
  };

  const columns = [
    {
      title: '',
      key: 'delete',
      render: (_, record) => (
        <Space size="middle">
          <Button onClick={() => handleDelete(record.id)} icon={<DeleteOutlined />} />
        </Space>
      ),
    },
    {
      title: t(Localization.Admin.Webhooks.columnUrl),
      dataIndex: 'url',
      key: 'url',
    },
    {
      title: t(Localization.Admin.Webhooks.columnEvents),
      dataIndex: 'events',
      key: 'events',
      render: events => (
        <>
          {
            // eslint-disable-next-line arrow-body-style
            events.map(event => {
              return convertEventStringToTag(event, t);
            })
          }
        </>
      ),
    },
    {
      title: t(Localization.Admin.Webhooks.columnSecret),
      dataIndex: 'secret',
      onCell: () => ({
        style: { minWidth: 200 },
      }),
      key: 'secret',
      render: secret => (
        <Space direction="horizontal">
          <Paragraph
            copyable={{
              text: secret,
              onCopy: () => message.success(t(Localization.Admin.Webhooks.copiedToClipboard)),
            }}
          >
            {showSecretMap[secret] ? secret : '**********'}
          </Paragraph>

          <Button
            type="link"
            style={{ top: '-7px' }}
            icon={<EyeOutlined />}
            onClick={() => handleToggleShowSecret(secret)}
          />
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title>
        <Translation translationKey={Localization.Admin.Webhooks.title} />
      </Title>
      <Paragraph>
        <Translation translationKey={Localization.Admin.Webhooks.description} />
      </Paragraph>
      <Paragraph>
        <Translation translationKey={Localization.Admin.Webhooks.readMoreDocs} />
      </Paragraph>

      <Table
        rowKey={record => record.id}
        columns={columns}
        dataSource={webhooks}
        pagination={false}
      />
      <br />
      <Button type="primary" onClick={showCreateModal}>
        <Translation translationKey={Localization.Admin.Webhooks.createWebhook} />
      </Button>
      <NewWebhookModal
        open={isModalOpen}
        onOk={handleModalSaveButton}
        onCancel={handleModalCancelButton}
      />
    </div>
  );
};

Webhooks.getLayout = function getLayout(page: ReactElement) {
  return <AdminLayout page={page} />;
};

export default Webhooks;
