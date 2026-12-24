import { Alert, Button } from 'antd';
import { FC } from 'react';
import { useTranslation } from 'next-export-i18n';
import Translation from '../Translation/Translation';
import { Localization } from '../../../types/localization';

export type ComponentErrorProps = {
  message?: string;
  componentName: string;
  details?: string;
  retryFunction?: () => void;
};

const openBugReport = () => {
  window.open(
    'https://github.com/owncast/owncast/issues/new?assignees=&labels=&template=bug-report-feature-request.yml',
    '_blank',
  );
};

const ErrorContent = ({
  message,
  componentName,
  details,
  canRetry,
}: {
  message: string;
  componentName: string;
  details: string;
  canRetry: boolean;
}) => (
  <div>
    <p>
      <Translation
        translationKey={Localization.Frontend.ComponentError.description}
        defaultText="There was an unexpected error. It would be appreciated if you would report this so it can be fixed in the future."
      />
    </p>
    {!!canRetry && (
      <p>
        <Translation
          translationKey={Localization.Frontend.ComponentError.retryDescription}
          defaultText="You may optionally retry, however functionality might not work as expected."
        />
      </p>
    )}
    <code>
      <div>
        {message && (
          <Translation
            translationKey={Localization.Frontend.componentError}
            defaultText="Error: {{message}}"
            vars={{ message }}
          />
        )}
      </div>
      <div>
        <Translation
          translationKey={Localization.Frontend.ComponentError.component}
          vars={{ componentName }}
          defaultText="Component: {{componentName}}"
        />
      </div>
      <div>{details && details}</div>
    </code>
  </div>
);

export const ComponentError: FC<ComponentErrorProps> = ({
  message,
  componentName,
  details,
  retryFunction,
}: ComponentErrorProps) => {
  const { t } = useTranslation();
  return (
    <Alert
      message={t(Localization.Frontend.ComponentError.title)}
      showIcon
      description=<ErrorContent
        message={message}
        details={details}
        componentName={componentName}
        canRetry={!!retryFunction}
      />
      type="error"
      action={
        <>
          {retryFunction && (
            <Button ghost size="small" onClick={retryFunction}>
              {t(Localization.Frontend.ComponentError.retry)}
            </Button>
          )}
          <Button ghost size="small" danger onClick={openBugReport}>
            {t(Localization.Frontend.ComponentError.reportError)}
          </Button>
        </>
      }
    />
  );
};
