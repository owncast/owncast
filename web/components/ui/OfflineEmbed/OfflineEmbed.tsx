/* eslint-disable react/no-danger */

import { FC, useEffect, useState } from 'react';
import classNames from 'classnames';
import Head from 'next/head';
import dynamic from 'next/dynamic';
import { Button, Typography } from 'antd';
import { useTranslation } from 'next-export-i18n';
import styles from './OfflineEmbed.module.scss';
import { Modal } from '../Modal/Modal';
import { Translation } from '../Translation/Translation';
import { Localization } from '../../../types/localization';

// The follow form is antd v6 (the first surface migrated off v4); theming
// comes from the app-wide AntdProvider in pages/_app.tsx. Load the form
// lazily so its chunk is only fetched when someone opens the follow modal.
const FollowForm = dynamic(
  () => import('../../modals/FollowModal/FollowForm').then(mod => mod.FollowForm),
  { ssr: false },
);

const { Title } = Typography;

export type OfflineEmbedProps = {
  streamName: string;
  subtitle?: string;
  image: string;
  supportsFollows: boolean;
};

enum EmbedMode {
  CannotFollow = 1,
  CanFollow,
}

export const OfflineEmbed: FC<OfflineEmbedProps> = ({
  streamName,
  subtitle,
  image,
  supportsFollows,
}) => {
  const { t } = useTranslation();
  const [currentMode, setCurrentMode] = useState(EmbedMode.CanFollow);
  const [showFollowModal, setShowFollowModal] = useState(false);

  useEffect(() => {
    if (!supportsFollows) {
      setCurrentMode(EmbedMode.CannotFollow);
    } else if (currentMode === EmbedMode.CannotFollow) {
      setCurrentMode(EmbedMode.CanFollow);
    }
  }, [supportsFollows]);

  const followButtonPressed = async () => {
    setShowFollowModal(true);
  };

  return (
    <div>
      <Head>
        <title>{streamName}</title>
      </Head>
      <div className={classNames(styles.offlineContainer)}>
        <div className={styles.content}>
          <Title level={1} className={styles.headerContainer}>
            <div className={styles.pageLogo} style={{ backgroundImage: `url(${image})` }} />
            <div className={styles.streamName}>{streamName}</div>
          </Title>

          <div className={styles.messageContainer}>
            <Title level={2} className={styles.offlineTitle}>
              <Translation
                translationKey={Localization.Frontend.OfflineEmbed.notLive}
                defaultText="This stream is not currently live."
              />
            </Title>
            <div className={styles.message} dangerouslySetInnerHTML={{ __html: subtitle }} />
          </div>

          {currentMode === EmbedMode.CanFollow && (
            <>
              <Button className={styles.followButton} type="primary" onClick={followButtonPressed}>
                <Translation
                  translationKey={Localization.Frontend.OfflineEmbed.followServer}
                  defaultText="Follow Server"
                />
              </Button>
              <Modal
                // t() HTML-escapes vars, and this title is plain text, so insert the name afterwards.
                title={t(Localization.Frontend.FollowModal.title, { name: '{{name}}' }).replace(
                  '{{name}}',
                  streamName,
                )}
                open={showFollowModal}
                handleCancel={() => setShowFollowModal(false)}
              >
                <FollowForm />
              </Modal>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
