// This displays a clickable user name (or whatever children element you provide), and displays a simple tooltip of created time. OnClick a modal with more information about the user is displayed.

import { useState, ReactNode, FC } from 'react';
import { Tooltip } from 'antd';
import { format } from 'date-fns';
import { useTranslation } from 'next-export-i18n';

import { UserDetailsModal } from './UserDetailsModal';

import { User, UserConnectionInfo } from '../../types/chat';
import { Localization } from '../../types/localization';

export type UserPopoverProps = {
  user: User;
  connectionInfo?: UserConnectionInfo | null;
  children: ReactNode;
};

export const UserPopover: FC<UserPopoverProps> = ({ user, connectionInfo = null, children }) => {
  const { t } = useTranslation();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const handleShowModal = () => {
    setIsModalOpen(true);
  };
  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const createdAtDate = format(new Date(user.createdAt), 'PP pp');

  return (
    <>
      <Tooltip
        title={
          <>
            {t(Localization.Admin.UserPopover.createdAt, { date: createdAtDate })}
            <br /> {t(Localization.Admin.UserPopover.moreInfo)}
          </>
        }
        placement="bottomLeft"
      >
        <button
          type="button"
          aria-label={t(Localization.Admin.UserPopover.showDetails)}
          className="user-item-container"
          onClick={handleShowModal}
        >
          {children}
        </button>
      </Tooltip>

      <UserDetailsModal
        user={user}
        connectionInfo={connectionInfo}
        open={isModalOpen}
        onClose={handleCloseModal}
      />
    </>
  );
};
