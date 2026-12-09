import { Alert, Input, Space, Spin, Collapse, Button } from 'antd';
import dynamic from 'next/dynamic';
import React, { FC, useState } from 'react';
import { useTranslation } from 'next-export-i18n';
import { isValidUrl } from '../../../utils/validators';
import { Translation } from '../../ui/Translation/Translation';
import { Localization } from '../../../types/localization';

// Lazy loaded components

const CheckCircleOutlined = dynamic(() => import('@ant-design/icons/CheckCircleOutlined'), {
  ssr: false,
});

export type IndieAuthModalProps = {
  authenticated: boolean;
  displayName: string;
  accessToken: string;
};

export const IndieAuthModal: FC<IndieAuthModalProps> = ({
  authenticated,
  displayName: username,
  accessToken,
}) => {
  const { t } = useTranslation();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [valid, setValid] = useState(false);
  const [host, setHost] = useState('');

  const message = !authenticated ? (
    <Translation
      translationKey={Localization.Frontend.IndieAuthModal.description}
      vars={{ username }}
      defaultText="Use your own domain to authenticate <span>{{username}}</span> or login as a previously authenticated chat user using IndieAuth."
    />
  ) : (
    <Translation
      translationKey={Localization.Frontend.AuthModal.alreadyAuthenticated}
      defaultText="<b>You are already authenticated</b>. However, you can add other domains or log in as a different user."
    />
  );

  let errorMessageText = errorMessage;
  if (errorMessageText) {
    if (errorMessageText.includes('url does not support indieauth')) {
      errorMessageText = t(Localization.Frontend.AuthModal.invalidIndieAuthUrl);
    }
  }

  const validate = (url: string) => {
    if (!isValidUrl(url)) {
      setValid(false);
      return;
    }

    if (!url.includes('.')) {
      setValid(false);
      return;
    }

    setValid(true);
  };

  const onInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Don't allow people to type custom ports or protocols.
    const char = (e.nativeEvent as any).data;
    if (char === ':') {
      return;
    }

    setHost(e.target.value);
    const h = `https://${e.target.value}`;
    validate(h);
  };

  const submitButtonPressed = async () => {
    if (!valid) {
      return;
    }

    setLoading(true);

    try {
      const url = `/api/auth/indieauth?accessToken=${accessToken}`;
      const h = `https://${host}`;
      const data = { authHost: h };
      const rawResponse = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });

      const content = await rawResponse.json();
      if (content.message) {
        setErrorMessage(content.message);
        setLoading(false);
        return;
      }
      if (!content.redirect) {
        setErrorMessage(t(Localization.Frontend.IndieAuthModal.noRedirect));
        setLoading(false);
        return;
      }

      if (content.redirect) {
        const { redirect } = content;
        window.location = redirect;
      }
    } catch (e) {
      setErrorMessage(e.message);
    }

    setLoading(false);
  };

  return (
    <Spin spinning={loading}>
      <Space orientation="vertical">
        {message}
        {errorMessageText && (
          <Alert
            message={t(Localization.Frontend.AuthModal.error)}
            description={errorMessageText}
            type="error"
            showIcon
          />
        )}
        <div>
          <Translation
            translationKey={Localization.Frontend.IndieAuthModal.domainLabel}
            defaultText="Your domain"
          />
        </div>
        <Input.Search
          addonBefore="https://"
          onInput={onInput}
          type="url"
          value={host}
          placeholder="yoursite.com"
          status={!valid && host.length > 0 ? 'error' : undefined}
          onSearch={submitButtonPressed}
          enterButton={
            <Button type={valid ? 'primary' : 'default'} disabled={!valid || host.length === 0}>
              <CheckCircleOutlined />
            </Button>
          }
        />

        <Collapse
          ghost
          items={[
            {
              key: 'header',
              label: (
                <Translation
                  translationKey={Localization.Frontend.IndieAuthModal.learnMore}
                  defaultText="Learn more about using IndieAuth to authenticate with chat."
                />
              ),
              children: (
                <>
                  <p>
                    <Translation
                      translationKey={Localization.Frontend.IndieAuthModal.explanation}
                      defaultText="IndieAuth allows for a completely independent and decentralized way of identifying yourself using your own domain."
                    />
                  </p>
                  <p>
                    <Translation
                      translationKey={Localization.Frontend.IndieAuthModal.ownInstance}
                      defaultText="If you run an Owncast instance, you can use that domain here. Otherwise, <a href='https://indieauth.net/#providers'>learn more about how you can support IndieAuth</a>."
                    />
                  </p>
                </>
              ),
            },
          ]}
        />
        <div>
          <Translation
            translationKey={Localization.Frontend.AuthModal.note}
            defaultText="<strong>Note</strong>: This is for authentication purposes only, and no personal information will be accessed or stored."
          />
        </div>
      </Space>
    </Spin>
  );
};
