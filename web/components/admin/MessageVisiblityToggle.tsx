// Custom component for AntDesign Button that makes an api call, then displays a confirmation icon upon
import { useState, useEffect, useRef, FC } from 'react';
import { Button, Tooltip } from 'antd';

import dynamic from 'next/dynamic';
import { useTranslation } from 'next-export-i18n';
import { fetchData, UPDATE_CHAT_MESSGAE_VIZ } from '../../utils/apis';
import { MessageType } from '../../types/chat';
import { isEmptyObject } from '../../utils/format';
import { Localization } from '../../types/localization';

// Lazy loaded components

const EyeOutlined = dynamic(() => import('@ant-design/icons/EyeOutlined'), {
  ssr: false,
});

const EyeInvisibleOutlined = dynamic(() => import('@ant-design/icons/EyeInvisibleOutlined'), {
  ssr: false,
});

const CheckCircleFilled = dynamic(() => import('@ant-design/icons/CheckCircleFilled'), {
  ssr: false,
});

const ExclamationCircleFilled = dynamic(() => import('@ant-design/icons/ExclamationCircleFilled'), {
  ssr: false,
});

export type MessageToggleProps = {
  isVisible: boolean;
  message: MessageType;
  setMessage: (message: MessageType) => void;
};

export const MessageVisiblityToggle: FC<MessageToggleProps> = ({
  isVisible,
  message,
  setMessage,
}) => {
  const { t } = useTranslation();
  const outcomeTimeout = useRef<number | null>(null);
  const [outcome, setOutcome] = useState(0);

  useEffect(
    () => () => {
      clearTimeout(outcomeTimeout.current);
      outcomeTimeout.current = null;
    },
    [],
  );

  if (!message || isEmptyObject(message)) {
    return null;
  }

  const { id: messageId } = message;

  const resetOutcome = () => {
    clearTimeout(outcomeTimeout.current);
    outcomeTimeout.current = window.setTimeout(() => {
      setOutcome(0);
    }, 3000);
  };

  const updateChatMessage = async () => {
    clearTimeout(outcomeTimeout.current);
    setOutcome(0);
    const result = await fetchData(UPDATE_CHAT_MESSGAE_VIZ, {
      auth: true,
      method: 'POST',
      data: {
        visible: !isVisible,
        idArray: [messageId],
      },
    });

    if (result.success && result.message === 'changed') {
      setMessage({ ...message, visible: !isVisible });
      setOutcome(1);
    } else {
      setMessage({ ...message, visible: isVisible });
      setOutcome(-1);
    }
    resetOutcome();
  };

  let outcomeIcon = <CheckCircleFilled style={{ color: 'transparent' }} />;
  if (outcome) {
    outcomeIcon =
      outcome > 0 ? (
        <CheckCircleFilled style={{ color: 'var(--ant-success)' }} />
      ) : (
        <ExclamationCircleFilled style={{ color: 'var(--ant-warning)' }} />
      );
  }

  const toolTipMessage = t(
    isVisible
      ? Localization.Admin.MessageVisibilityToggle.hide
      : Localization.Admin.MessageVisibilityToggle.show,
  );
  return (
    <div className={`toggle-switch ${isVisible ? '' : 'hidden'}`}>
      <span className="outcome-icon">{outcomeIcon}</span>
      <Tooltip title={toolTipMessage} placement="topRight">
        <Button
          shape="circle"
          size="small"
          type="text"
          icon={isVisible ? <EyeOutlined /> : <EyeInvisibleOutlined />}
          onClick={updateChatMessage}
        />
      </Tooltip>
    </div>
  );
};
