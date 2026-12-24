import { FC, useState } from 'react';

import { Button, Input, Modal } from 'antd';
import { useTranslation } from 'next-export-i18n';
import { STATUS_ERROR, STATUS_SUCCESS } from '../../utils/input-statuses';
import { fetchData, FEDERATION_MESSAGE_SEND } from '../../utils/apis';
import { Localization } from '../../types/localization';

const { TextArea } = Input;

export type ComposeFederatedPostProps = {
  open: boolean;
  handleClose: () => void;
};

export const ComposeFederatedPost: FC<ComposeFederatedPostProps> = ({ open, handleClose }) => {
  const { t } = useTranslation();
  const [content, setContent] = useState('');
  const [postPending, setPostPending] = useState(false);
  const [postSuccessState, setPostSuccessState] = useState(null);

  function handleEditorChange(e) {
    setContent(e.target.value);
  }

  function close() {
    setPostPending(false);
    setPostSuccessState(null);
    handleClose();
  }

  async function sendButtonClicked() {
    setPostPending(true);

    const data = {
      value: content,
    };
    try {
      await fetchData(FEDERATION_MESSAGE_SEND, {
        data,
        method: 'POST',
        auth: true,
      });
      setPostSuccessState(STATUS_SUCCESS);
      setTimeout(close, 1000);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
      setPostSuccessState(STATUS_ERROR);
    }
    setPostPending(false);
  }

  return (
    <Modal
      destroyOnClose
      width={600}
      title={t(Localization.Admin.ComposeFederatedPost.title)}
      open={open}
      onCancel={handleClose}
      footer={[
        <Button onClick={() => handleClose()}>
          {t(Localization.Admin.ComposeFederatedPost.cancel)}
        </Button>,
        <Button
          type="primary"
          onClick={sendButtonClicked}
          disabled={postPending || postSuccessState}
          loading={postPending}
        >
          {postSuccessState
            ? t(
                postSuccessState === STATUS_SUCCESS
                  ? Localization.Admin.ComposeFederatedPost.statusSuccess
                  : Localization.Admin.ComposeFederatedPost.statusError,
              ).toUpperCase()
            : t(Localization.Admin.ComposeFederatedPost.post)}
        </Button>,
      ]}
    >
      <h3>{t(Localization.Admin.ComposeFederatedPost.description)}</h3>
      <TextArea
        placeholder={t(Localization.Admin.ComposeFederatedPost.placeholder)}
        size="large"
        showCount
        maxLength={500}
        style={{ height: '150px', width: '100%' }}
        onChange={handleEditorChange}
      />
    </Modal>
  );
};
