import { Modal, Button } from 'antd';
import { FC } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from 'next-export-i18n';
import { USER_ENABLED_TOGGLE, fetchData } from '../../utils/apis';
import { User } from '../../types/chat';
import { Localization } from '../../types/localization';
import { translateWithNode } from '../../utils/translateWithNode';

// Lazy loaded components

const ExclamationCircleFilled = dynamic(() => import('@ant-design/icons/ExclamationCircleFilled'), {
  ssr: false,
});

const QuestionCircleFilled = dynamic(() => import('@ant-design/icons/QuestionCircleFilled'), {
  ssr: false,
});

const StopTwoTone = dynamic(() => import('@ant-design/icons/StopTwoTone'), {
  ssr: false,
});

export type BanUserButtonProps = {
  user: User;
  isEnabled: Boolean; // = this user's current status
  label?: string;
  onClick?: () => void;
};

export const BanUserButton: FC<BanUserButtonProps> = ({
  user,
  isEnabled,
  label = '',
  onClick = null,
}) => {
  const { t } = useTranslation();

  async function buttonClicked({ id }): Promise<Boolean> {
    const data = {
      userId: id,
      enabled: !isEnabled, // set user to this value
    };
    try {
      const result = await fetchData(USER_ENABLED_TOGGLE, {
        data,
        method: 'POST',
        auth: true,
      });
      return result.success;
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    }
    return false;
  }

  const icon = isEnabled ? (
    <ExclamationCircleFilled style={{ color: 'var(--ant-error)' }} />
  ) : (
    <QuestionCircleFilled style={{ color: 'var(--ant-warning)' }} />
  );

  const content = translateWithNode(
    t,
    isEnabled
      ? Localization.Admin.BanUserButton.confirmBan
      : Localization.Admin.BanUserButton.confirmUnban,
    'name',
    <strong>{user.displayName}</strong>,
  );

  const confirmBlockAction = () => {
    Modal.confirm({
      title: isEnabled
        ? t(Localization.Admin.BanUserButton.confirmBanTitle)
        : t(Localization.Admin.BanUserButton.confirmUnbanTitle),
      content,
      onCancel: () => {},
      onOk: () =>
        new Promise((resolve, reject) => {
          const result = buttonClicked(user);
          if (result) {
            // wait a bit before closing so the user/client tables repopulate
            // GW: TODO: put users/clients data in global app context instead, then call a function here to update that state. (current in another branch)
            setTimeout(() => {
              resolve(result);
              onClick?.();
            }, 3000);
          } else {
            reject();
          }
        }),
      okType: 'danger',
      okText: isEnabled ? t(Localization.Admin.BanUserButton.okBan) : null,
      icon,
    });
  };

  return (
    <Button
      type="primary"
      onClick={confirmBlockAction}
      size="small"
      icon={isEnabled ? <StopTwoTone twoToneColor="#ff4d4f" /> : null}
      className="block-user-button"
    >
      {label ||
        (isEnabled
          ? t(Localization.Admin.BanUserButton.ban)
          : t(Localization.Admin.BanUserButton.unban))}
    </Button>
  );
};
