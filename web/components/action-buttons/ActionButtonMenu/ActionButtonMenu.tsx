import { FC } from 'react';
import { Button, Dropdown } from 'antd';
import classNames from 'classnames';
import dynamic from 'next/dynamic';
import styles from './ActionButtonMenu.module.scss';
import { ExternalAction, ExternalActionUtils } from '../../../interfaces/external-action';
import { Translation } from '../../ui/Translation/Translation';
import { Localization } from '../../../types/localization';

// Lazy loaded components

const EllipsisOutlined = dynamic(() => import('@ant-design/icons/EllipsisOutlined'), {
  ssr: false,
});

const HeartOutlined = dynamic(() => import('@ant-design/icons/HeartOutlined'), {
  ssr: false,
});

const BellOutlined = dynamic(() => import('@ant-design/icons/BellOutlined'), {
  ssr: false,
});

const NOTIFY_KEY = 'notify';
const FOLLOW_KEY = 'follow';

export type ActionButtonMenuProps = {
  actions: ExternalAction[];
  showFollowItem?: boolean;
  showNotifyItem?: boolean;
  externalActionSelected: (action: ExternalAction) => void;
  notifyItemSelected: () => void;
  followItemSelected: () => void;
  className?: string;
};

export const ActionButtonMenu: FC<ActionButtonMenuProps> = ({
  actions,
  externalActionSelected,
  notifyItemSelected,
  followItemSelected,
  showFollowItem,
  showNotifyItem,
  className,
}) => {
  const onClick = a => {
    if (a.key === NOTIFY_KEY) {
      notifyItemSelected();
      return;
    }
    if (a.key === FOLLOW_KEY) {
      followItemSelected();
      return;
    }
    // Find the action using the utility function
    const action = ExternalActionUtils.findByKey(actions, a.key);
    if (action) {
      externalActionSelected(action);
    }
  };

  const items = actions.map(action => ({
    key: ExternalActionUtils.generateKey(action),
    label: (
      <span className={styles.item}>
        {action.icon && <img className={styles.icon} src={action.icon} alt={action.title} />}{' '}
        {action.title}
      </span>
    ),
  }));

  if (showFollowItem) {
    items.unshift({
      key: FOLLOW_KEY,
      label: (
        <span className={styles.item}>
          <HeartOutlined className={styles.icon} />{' '}
          <Translation
            translationKey={Localization.Frontend.ActionButtons.followThisStream}
            defaultText="Follow this stream"
          />
        </span>
      ),
    });
  }

  if (showNotifyItem) {
    items.unshift({
      key: NOTIFY_KEY,
      label: (
        <span className={styles.item}>
          <BellOutlined className={styles.icon} />
          <Translation
            translationKey={Localization.Frontend.ActionButtons.notifyWhenLive}
            defaultText="Notify when live"
          />
        </span>
      ),
    });
  }

  const dropdownClasses = classNames([styles.menu, className]);

  return (
    <Dropdown
      menu={{ items, onClick }}
      placement="bottomRight"
      trigger={['click']}
      className={dropdownClasses}
    >
      <div className={styles.buttonWrap}>
        <Button
          type="default"
          onClick={e => e.preventDefault()}
          size="large"
          icon={<EllipsisOutlined size={6} style={{ rotate: '90deg' }} />}
          className={styles.menuButton}
        />
      </div>
    </Dropdown>
  );
};
