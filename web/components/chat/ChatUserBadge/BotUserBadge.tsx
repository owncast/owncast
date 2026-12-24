import dynamic from 'next/dynamic';
import { FC } from 'react';
import { useTranslation } from 'next-export-i18n';
import { ChatUserBadge } from './ChatUserBadge';
import { Localization } from '../../../types/localization';

// Lazy loaded components

const BulbFilled = dynamic(() => import('@ant-design/icons/BulbFilled'), {
  ssr: false,
});

export type BotBadgeProps = {
  userColor: number;
};

export const BotUserBadge: FC<BotBadgeProps> = ({ userColor }) => {
  const { t } = useTranslation();
  return (
    <ChatUserBadge
      badge={<BulbFilled />}
      userColor={userColor}
      title={t(Localization.Frontend.ChatUserBadge.bot)}
    />
  );
};
