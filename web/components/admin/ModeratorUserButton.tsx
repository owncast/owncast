import { Modal, Button } from 'antd';

import { FC } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from 'next-export-i18n';
import { USER_SET_MODERATOR, fetchData } from '../../utils/apis';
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

const SafetyCertificateTwoTone = dynamic(
  () => import('@ant-design/icons/SafetyCertificateTwoTone'),
  {
    ssr: false,
  },
);

export type ModeratorUserButtonProps = {
  user: User;
  onClick?: () => void;
};

export const ModeratorUserButton: FC<ModeratorUserButtonProps> = ({ user, onClick = null }) => {
  const { t } = useTranslation();

  async function buttonClicked({ id }, setAsModerator: Boolean): Promise<Boolean> {
    const data = {
      userId: id,
      isModerator: setAsModerator,
    };
    try {
      const result = await fetchData(USER_SET_MODERATOR, {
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

  const isModerator = user.scopes?.includes('MODERATOR');
  const icon = isModerator ? (
    <ExclamationCircleFilled style={{ color: 'var(--ant-error)' }} />
  ) : (
    <QuestionCircleFilled style={{ color: 'var(--ant-warning)' }} />
  );

  const content = translateWithNode(
    t,
    isModerator
      ? Localization.Admin.ModeratorUserButton.confirmRemove
      : Localization.Admin.ModeratorUserButton.confirmAdd,
    'name',
    <strong>{user.displayName}</strong>,
  );

  const confirmBlockAction = () => {
    Modal.confirm({
      title: isModerator
        ? t(Localization.Admin.ModeratorUserButton.confirmRemoveTitle)
        : t(Localization.Admin.ModeratorUserButton.confirmAddTitle),
      content,
      onCancel: () => {},
      onOk: () =>
        new Promise((resolve, reject) => {
          const result = buttonClicked(user, !isModerator);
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
      okText: isModerator ? t(Localization.Admin.ModeratorUserButton.okRemove) : null,
      icon,
    });
  };

  return (
    <Button
      type="primary"
      onClick={confirmBlockAction}
      size="small"
      icon={
        isModerator ? (
          <StopTwoTone twoToneColor="#ff4d4f" />
        ) : (
          <SafetyCertificateTwoTone twoToneColor="#22bb44" />
        )
      }
      className="block-user-button"
    >
      {isModerator
        ? t(Localization.Admin.ModeratorUserButton.remove)
        : t(Localization.Admin.ModeratorUserButton.add)}
    </Button>
  );
};
