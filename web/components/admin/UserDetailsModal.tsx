// Modal showing the full metadata for a single user (creation date, previous
// names, connection info when available, ban status) plus ban/moderator
// actions. Rendered by UserPopover (opened by clicking a user's name) and by
// the admin users table (opened by clicking a row).

import { FC } from 'react';
import { Divider, Modal, Typography, Row, Col, Space } from 'antd';
import { format, formatDistanceToNow } from 'date-fns';
import { uniq } from 'lodash';
import { useTranslation } from 'next-export-i18n';

import { BanUserButton } from './BanUserButton';
import { ModeratorUserButton } from './ModeratorUserButton';

import { User, UserConnectionInfo } from '../../types/chat';
import { Localization } from '../../types/localization';
import { formatDisplayDate, formatUAstring } from '../../utils/format';
import { translateWithNode } from '../../utils/translateWithNode';
import { Translation } from '../ui/Translation/Translation';

export type UserDetailsModalProps = {
  user: User;
  open: boolean;
  onClose: () => void;
  connectionInfo?: UserConnectionInfo | null;
};

export const UserDetailsModal: FC<UserDetailsModalProps> = ({
  user,
  open,
  onClose,
  connectionInfo = null,
}) => {
  const { t } = useTranslation();
  const { displayName, createdAt, previousNames, nameChangedAt, disabledAt, disabledReason } = user;
  const { connectedAt, messageCount, userAgent } = connectionInfo || {};

  let lastNameChangeDate = null;
  const nameList = previousNames && [...previousNames];

  if (previousNames && previousNames.length > 1 && nameChangedAt) {
    lastNameChangeDate = new Date(nameChangedAt);
    // reverse prev names for display purposes
    nameList.reverse();
  }

  const createdAtDate = format(new Date(createdAt), 'PP pp');

  const lastNameChangeDuration = lastNameChangeDate
    ? formatDistanceToNow(lastNameChangeDate)
    : null;

  return (
    <Modal
      destroyOnClose
      width={600}
      cancelText={t(Localization.Admin.UserDetailsModal.close)}
      okButtonProps={{ style: { display: 'none' } }}
      title={translateWithNode(t, Localization.Admin.UserDetailsModal.title, 'name', displayName)}
      open={open}
      onOk={onClose}
      onCancel={onClose}
    >
      <div className="user-details">
        <Typography.Title level={4}>{displayName}</Typography.Title>
        <p className="created-at">
          {t(Localization.Admin.UserDetailsModal.createdAt, { date: createdAtDate })}
        </p>
        <Row gutter={16}>
          {connectionInfo && (
            <Col md={lastNameChangeDate ? 12 : 24}>
              <Typography.Title level={5}>
                {t(Localization.Admin.UserDetailsModal.connectedToChat)}
              </Typography.Title>
              <ul className="connection-info">
                <li>
                  <strong>{t(Localization.Admin.UserDetailsModal.activeFor)}</strong>{' '}
                  {formatDistanceToNow(new Date(connectedAt))}
                </li>
                <li>
                  <strong>{t(Localization.Admin.UserDetailsModal.messagesSent)}</strong>{' '}
                  {messageCount}
                </li>
                <li>
                  <strong>{t(Localization.Admin.UserDetailsModal.userAgent)}</strong>
                  <br />
                  {formatUAstring(userAgent)}
                </li>
              </ul>
            </Col>
          )}
          {lastNameChangeDate && (
            <Col md={connectionInfo ? 12 : 24}>
              <Typography.Title level={5}>
                {t(Localization.Admin.UserDetailsModal.alsoSeenAs)}
              </Typography.Title>
              <ul className="previous-names-list">
                {uniq(nameList).map((name, index) => (
                  <li className={index === 0 ? 'latest' : ''}>
                    <span className="user-name-item">{name}</span>
                    {index === 0
                      ? ` ${t(Localization.Admin.UserDetailsModal.changedAgo, { duration: lastNameChangeDuration })}`
                      : ''}
                  </li>
                ))}
              </ul>
            </Col>
          )}
        </Row>
        <Divider />
        <Space direction="horizontal">
          {disabledAt ? (
            <>
              {translateWithNode(
                t,
                Localization.Admin.UserDetailsModal.bannedOn,
                'date',
                <code>{formatDisplayDate(disabledAt)}</code>,
              )}
              {disabledReason && (
                <p>
                  <strong>
                    <Translation
                      translationKey={Localization.Admin.Users.banReason}
                      defaultText="Ban reason"
                    />
                    :
                  </strong>{' '}
                  {disabledReason}
                </p>
              )}
              <BanUserButton
                label={t(Localization.Admin.UserDetailsModal.unbanThisUser)}
                user={user}
                isEnabled={false}
                onClick={onClose}
              />
            </>
          ) : (
            <BanUserButton
              label={t(Localization.Admin.UserDetailsModal.banThisUser)}
              user={user}
              isEnabled
              onClick={onClose}
            />
          )}
          <ModeratorUserButton user={user} onClick={onClose} />
        </Space>
      </div>
    </Modal>
  );
};
