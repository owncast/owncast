import { useState, useEffect, ReactElement } from 'react';
import {
  Table,
  Tag,
  Space,
  Button,
  Modal,
  Checkbox,
  Input,
  Typography,
  Row,
  Col,
  Tooltip,
} from 'antd';

import { format } from 'date-fns';

import dynamic from 'next/dynamic';
import { useTranslation } from 'next-export-i18n';
import {
  fetchData,
  ACCESS_TOKENS,
  DELETE_ACCESS_TOKEN,
  CREATE_ACCESS_TOKEN,
} from '../../utils/apis';
import { Localization } from '../../types/localization';
import { Translation } from '../../components/ui/Translation/Translation';

import { AdminLayout } from '../../components/layouts/AdminLayout';

const { Title, Paragraph } = Typography;

// Lazy loaded components

const DeleteOutlined = dynamic(() => import('@ant-design/icons/DeleteOutlined'), {
  ssr: false,
});

const availableScopes = {
  CAN_SEND_SYSTEM_MESSAGES: {
    name: Localization.Admin.AccessTokens.systemMessages,
    description: Localization.Admin.AccessTokens.systemMessagesDescription,
    color: 'purple',
  },
  CAN_SEND_MESSAGES: {
    name: Localization.Admin.AccessTokens.userChatMessages,
    description: Localization.Admin.AccessTokens.userChatMessagesDescription,
    color: 'green',
  },
  HAS_ADMIN_ACCESS: {
    name: Localization.Admin.AccessTokens.adminAccess,
    description: Localization.Admin.AccessTokens.adminAccessDescription,
    color: 'red',
  },
};

function convertScopeStringToTag(scopeString: string, t: (key: string) => string) {
  if (!scopeString || !availableScopes[scopeString]) {
    return null;
  }

  const scope = availableScopes[scopeString];

  return (
    <Tooltip key={scopeString} title={t(scope.description)}>
      <Tag color={scope.color}>{t(scope.name)}</Tag>
    </Tooltip>
  );
}

interface Props {
  onCancel: () => void;
  onOk: any; // todo: make better type
  open: boolean;
}
const NewTokenModal = (props: Props) => {
  const { onOk, onCancel, open } = props;
  const { t } = useTranslation();
  const [selectedScopes, setSelectedScopes] = useState([]);
  const [name, setName] = useState('');

  const scopes = Object.keys(availableScopes).map(key => ({
    value: key,
    label: t(availableScopes[key].description),
  }));

  function onChange(checkedValues) {
    setSelectedScopes(checkedValues);
  }

  function saveToken() {
    onOk(name, selectedScopes);

    // Clear the modal
    setSelectedScopes([]);
    setName('');
  }

  const okButtonProps = {
    disabled: selectedScopes.length === 0 || name === '',
  };

  function selectAll() {
    setSelectedScopes(Object.keys(availableScopes));
  }
  const checkboxes = scopes.map(singleEvent => (
    <Col span={8} key={singleEvent.value}>
      <Checkbox value={singleEvent.value}>{singleEvent.label}</Checkbox>
    </Col>
  ));

  return (
    <Modal
      title={t(Localization.Admin.AccessTokens.createNewAccessToken)}
      open={open}
      onOk={saveToken}
      onCancel={onCancel}
      okButtonProps={okButtonProps}
    >
      <p>
        <p>
          <Translation translationKey={Localization.Admin.AccessTokens.nameDescription} />
        </p>
        <Input
          value={name}
          placeholder={t(Localization.Admin.AccessTokens.namePlaceholder)}
          onChange={input => setName(input.currentTarget.value)}
        />
      </p>

      <p>
        <Translation translationKey={Localization.Admin.AccessTokens.selectPermissions} />
      </p>
      <Checkbox.Group style={{ width: '100%' }} value={selectedScopes} onChange={onChange}>
        <Row>{checkboxes}</Row>
      </Checkbox.Group>

      <p>
        <Button type="primary" onClick={selectAll}>
          <Translation translationKey={Localization.Admin.AccessTokens.selectAll} />
        </Button>
      </p>
    </Modal>
  );
};

const AccessTokens = () => {
  const { t } = useTranslation();
  const [tokens, setTokens] = useState([]);
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);

  function handleError(error) {
    console.error('error', error);
  }

  async function getAccessTokens() {
    try {
      const result = await fetchData(ACCESS_TOKENS);
      setTokens(result);
    } catch (error) {
      handleError(error);
    }
  }
  useEffect(() => {
    getAccessTokens();
  }, []);

  async function handleDeleteToken(token) {
    try {
      await fetchData(DELETE_ACCESS_TOKEN, {
        method: 'POST',
        data: { token },
      });
      getAccessTokens();
    } catch (error) {
      handleError(error);
    }
  }

  async function handleSaveToken(name: string, scopes: string[]) {
    try {
      const newToken = await fetchData(CREATE_ACCESS_TOKEN, {
        method: 'POST',
        data: { name, scopes },
      });
      setTokens(tokens.concat(newToken));
    } catch (error) {
      handleError(error);
    }
  }

  const columns = [
    {
      title: '',
      key: 'delete',
      render: (_, record) => (
        <Space size="middle">
          <Button onClick={() => handleDeleteToken(record.accessToken)} icon={<DeleteOutlined />} />
        </Space>
      ),
    },
    {
      title: t(Localization.Admin.AccessTokens.columnName),
      dataIndex: 'displayName',
      key: 'displayName',
    },
    {
      title: t(Localization.Admin.AccessTokens.columnToken),
      dataIndex: 'accessToken',
      key: 'accessToken',
      render: text => <Input.Password size="small" bordered={false} value={text} />,
    },
    {
      title: t(Localization.Admin.AccessTokens.columnScopes),
      dataIndex: 'scopes',
      key: 'scopes',
      // eslint-disable-next-line react/destructuring-assignment
      render: scopes => <>{scopes.map(scope => convertScopeStringToTag(scope, t))}</>,
    },
    {
      title: t(Localization.Admin.AccessTokens.columnLastUsed),
      dataIndex: 'lastUsed',
      key: 'lastUsed',
      render: lastUsed => {
        if (!lastUsed) {
          return t(Localization.Admin.AccessTokens.never);
        }
        const dateObject = new Date(lastUsed);
        return format(dateObject, 'P p');
      },
    },
  ];

  const showCreateTokenModal = () => {
    setIsTokenModalOpen(true);
  };

  const handleTokenModalSaveButton = (name, scopes) => {
    setIsTokenModalOpen(false);
    handleSaveToken(name, scopes);
  };

  const handleTokenModalCancel = () => {
    setIsTokenModalOpen(false);
  };

  return (
    <div>
      <Title>
        <Translation translationKey={Localization.Admin.AccessTokens.title} />
      </Title>
      <Paragraph>
        <Translation translationKey={Localization.Admin.AccessTokens.description} />
      </Paragraph>
      <Paragraph>
        <Translation translationKey={Localization.Admin.AccessTokens.readMoreDocs} />
      </Paragraph>

      <Table rowKey="token" columns={columns} dataSource={tokens} pagination={false} />
      <br />
      <Button type="primary" onClick={showCreateTokenModal}>
        <Translation translationKey={Localization.Admin.AccessTokens.createAccessToken} />
      </Button>
      <NewTokenModal
        open={isTokenModalOpen}
        onOk={handleTokenModalSaveButton}
        onCancel={handleTokenModalCancel}
      />
    </div>
  );
};

AccessTokens.getLayout = function getLayout(page: ReactElement) {
  return <AdminLayout page={page} />;
};

export default AccessTokens;
