import { FC } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'next-export-i18n';
import { Localization } from '../../types/localization';

import { StatusState } from '../../utils/input-statuses';

export type FormStatusIndicatorProps = {
  status: StatusState;
};

// Shown when a status is created without its own message.
const DEFAULT_MESSAGES = {
  success: Localization.Admin.StatusMessages.success,
  error: Localization.Admin.StatusMessages.errorOccurred,
  invalid: Localization.Admin.StatusMessages.errorOccurred,
};

export const FormStatusIndicator: FC<FormStatusIndicatorProps> = ({ status }) => {
  const { t } = useTranslation();
  const { type, icon } = status || {};
  const message = status?.message || (DEFAULT_MESSAGES[type] && t(DEFAULT_MESSAGES[type]));
  const classes = classNames({
    'status-container': true,
    [`status-${type}`]: type,
    empty: !message && !icon,
  });
  return (
    <span className={classes}>
      {icon ? <span className="status-icon">{icon}</span> : null}
      {message ? <span className="status-message">{message}</span> : null}
    </span>
  );
};
export default FormStatusIndicator;
