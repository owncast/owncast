import dynamic from 'next/dynamic';
import { FC } from 'react';
import { useTranslation } from 'next-export-i18n';
import { ChatUserBadge } from './ChatUserBadge';
import { Localization } from '../../../types/localization';

// Lazy loaded components

const SafetyCertificateFilled = dynamic(() => import('@ant-design/icons/SafetyCertificateFilled'), {
  ssr: false,
});

export type AuthedUserBadgeProps = {
  userColor: number;
};

export const AuthedUserBadge: FC<AuthedUserBadgeProps> = ({ userColor }) => {
  const { t } = useTranslation();
  return (
    <ChatUserBadge
      badge={<SafetyCertificateFilled />}
      userColor={userColor}
      title={t(Localization.Frontend.ChatUserBadge.authenticated)}
    />
  );
};
