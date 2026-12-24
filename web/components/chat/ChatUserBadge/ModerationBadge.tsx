import dynamic from 'next/dynamic';
import { FC } from 'react';
import { useTranslation } from 'next-export-i18n';
import { ChatUserBadge } from './ChatUserBadge';
import { Localization } from '../../../types/localization';

// Lazy loaded components

const StarFilled = dynamic(() => import('@ant-design/icons/StarFilled'), {
  ssr: false,
});

export type ModerationBadgeProps = {
  userColor: number;
};

export const ModerationBadge: FC<ModerationBadgeProps> = ({ userColor }) => {
  const { t } = useTranslation();
  return (
    <ChatUserBadge
      badge={<StarFilled />}
      userColor={userColor}
      title={t(Localization.Frontend.ChatUserBadge.moderator)}
    />
  );
};
