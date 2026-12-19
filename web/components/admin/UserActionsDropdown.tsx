import { Button, Dropdown, Modal } from 'antd';
import type { MenuProps } from 'antd';
import { FC, ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from 'next-export-i18n';
import { USER_ENABLED_TOGGLE, USER_SET_MODERATOR, DELETE_USER, fetchData } from '../../utils/apis';
import { User } from '../../types/chat';
import { Localization } from '../../types/localization';
import { translateWithNode } from '../../utils/translateWithNode';

// Lazy loaded components

const DownOutlined = dynamic(() => import('@ant-design/icons/DownOutlined'), {
  ssr: false,
});

const ExclamationCircleFilled = dynamic(() => import('@ant-design/icons/ExclamationCircleFilled'), {
  ssr: false,
});

export type UserActionsDropdownProps = {
  user: User;
  onChanged?: () => void;
};

// UserActionsDropdown collapses the per-user moderation actions (moderator
// toggle, ban/unban, delete) into a single dropdown. Every action confirms
// before it runs, and calls onChanged so the caller can refresh its data.
export const UserActionsDropdown: FC<UserActionsDropdownProps> = ({ user, onChanged = null }) => {
  const { t } = useTranslation();
  const isEnabled = !user.disabledAt;
  const isModerator = user.scopes?.includes('MODERATOR');

  async function runAction(url: string, data: Record<string, unknown>) {
    try {
      const result = await fetchData(url, { data, method: 'POST', auth: true });
      if (result?.success) {
        onChanged?.();
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    }
  }

  function showConfirm(options: {
    title: string;
    content: ReactNode;
    okText: string;
    danger?: boolean;
    onOk: () => Promise<void>;
  }) {
    Modal.confirm({
      title: options.title,
      icon: (
        <ExclamationCircleFilled
          style={{ color: options.danger ? 'var(--ant-error)' : 'var(--ant-warning)' }}
        />
      ),
      content: options.content,
      okText: options.okText,
      okType: options.danger ? 'danger' : 'primary',
      onOk: options.onOk,
    });
  }

  const name = <strong>{user.displayName}</strong>;

  const onModerator = () =>
    showConfirm({
      title: isModerator
        ? t(Localization.Admin.UserActions.removeModerator)
        : t(Localization.Admin.UserActions.addModerator),
      content: translateWithNode(
        t,
        isModerator
          ? Localization.Admin.UserActions.confirmRemoveModerator
          : Localization.Admin.UserActions.confirmAddModerator,
        'name',
        name,
      ),
      okText: isModerator
        ? t(Localization.Admin.UserActions.okRemove)
        : t(Localization.Admin.UserActions.okAdd),
      onOk: () => runAction(USER_SET_MODERATOR, { userId: user.id, isModerator: !isModerator }),
    });

  const onBan = () =>
    showConfirm({
      title: isEnabled
        ? t(Localization.Admin.UserActions.banUser)
        : t(Localization.Admin.UserActions.unbanUser),
      danger: true,
      content: translateWithNode(
        t,
        isEnabled
          ? Localization.Admin.UserActions.confirmBan
          : Localization.Admin.UserActions.confirmUnban,
        'name',
        name,
      ),
      okText: isEnabled
        ? t(Localization.Admin.UserActions.okBan)
        : t(Localization.Admin.UserActions.okUnban),
      onOk: () => runAction(USER_ENABLED_TOGGLE, { userId: user.id, enabled: !isEnabled }),
    });

  const onDelete = () =>
    showConfirm({
      title: t(Localization.Admin.UserActions.deleteUser),
      danger: true,
      content: translateWithNode(t, Localization.Admin.UserActions.confirmDelete, 'name', name),
      okText: t(Localization.Admin.UserActions.okDelete),
      onOk: () => runAction(DELETE_USER, { userId: user.id }),
    });

  const menuItems: MenuProps['items'] = [
    {
      key: 'moderator',
      label: isModerator
        ? t(Localization.Admin.UserActions.removeModerator)
        : t(Localization.Admin.UserActions.addModerator),
      onClick: onModerator,
    },
    {
      key: 'ban',
      label: isEnabled
        ? t(Localization.Admin.UserActions.banUser)
        : t(Localization.Admin.UserActions.unbanUser),
      onClick: onBan,
    },
    { type: 'divider' },
    {
      key: 'delete',
      label: t(Localization.Admin.UserActions.deleteUser),
      danger: true,
      onClick: onDelete,
    },
  ];

  return (
    <Dropdown menu={{ items: menuItems }} trigger={['click']}>
      <Button size="small">
        {t(Localization.Admin.UserActions.actions)} <DownOutlined />
      </Button>
    </Dropdown>
  );
};
