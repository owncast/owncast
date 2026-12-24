import { Alert, Button, Input, Space, Spin, Collapse } from 'antd';
import React, { FC, useEffect, useState } from 'react';
import { useTranslation } from 'next-export-i18n';
import dynamic from 'next/dynamic';
import styles from './FediAuthModal.module.scss';
import { isValidFediverseAccount } from '../../../utils/validators';
import {
  getPendingFediverseAuth,
  setPendingFediverseAuth,
  clearPendingFediverseAuth,
} from '../../../utils/fediverseAuthSession';
import { Translation } from '../../ui/Translation/Translation';
import { Localization } from '../../../types/localization';

// Lazy loaded components

const CheckCircleOutlined = dynamic(() => import('@ant-design/icons/CheckCircleOutlined'), {
  ssr: false,
});

export type FediAuthModalProps = {
  authenticated: boolean;
  displayName: string;
  accessToken: string;
};

export const FediAuthModal: FC<FediAuthModalProps> = ({
  authenticated,
  displayName,
  accessToken,
}) => {
  const { t } = useTranslation();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [valid, setValid] = useState(false);
  const [account, setAccount] = useState('');
  const [code, setCode] = useState('');
  const [verifyingCode, setVerifyingCode] = useState(false);

  // Restore an in-progress verification if the viewer left and came back (e.g.
  // backgrounded the tab to copy their code) within the OTP lifetime.
  useEffect(() => {
    const pending = getPendingFediverseAuth();
    if (pending) {
      setAccount(pending.account);
      setValid(isValidFediverseAccount(pending.account));
      setVerifyingCode(true);
    }
  }, []);

  const message = !authenticated ? (
    <Translation
      translationKey={Localization.Frontend.FediAuthModal.description}
      vars={{ displayName }}
      defaultText="Receive a direct message on the Fediverse to link your account to <strong>{{displayName}}</strong>, or login as a previously linked chat user."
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

  const validate = (acct: string) => {
    setValid(isValidFediverseAccount(acct));
  };

  const onInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAccount(e.target.value);
    validate(e.target.value);
  };

  const makeRequest = async (url, data) => {
    const rawResponse = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    let content: { message?: string } = {};
    try {
      content = await rawResponse.json();
    } catch {
      // Non-JSON response; the status check below handles it.
    }

    if (content.message) {
      // Callers set the error message, so just surface it.
      setLoading(false);
      throw new Error(content.message);
    }
    if (!rawResponse.ok) {
      setLoading(false);
      throw new Error(t(Localization.Frontend.FediAuthModal.somethingWentWrong));
    }
  };

  const submitCodePressed = async () => {
    setLoading(true);
    const url = `/api/auth/fediverse/verify?accessToken=${accessToken}`;
    const data = { code };

    try {
      await makeRequest(url, data);

      // Verified. Drop the persisted state and reload the page.
      clearPendingFediverseAuth();
      window.location.href = '/';
    } catch (e) {
      console.error(e);
      setErrorMessage(e.message);
    }
    setLoading(false);
  };

  const submitAccountPressed = async () => {
    if (!valid) {
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    const url = `/api/auth/fediverse?accessToken=${accessToken}`;
    const normalizedAccount = account.replace(/^@+/, '');
    const data = { account: normalizedAccount };

    try {
      await makeRequest(url, data);
      setPendingFediverseAuth(normalizedAccount);
      setVerifyingCode(true);
    } catch (e) {
      console.error(e);
      setErrorMessage(e.message);
    }
    setLoading(false);
  };

  const inputCodeStep = (
    <div>
      <Translation
        translationKey={Localization.Frontend.FediAuthModal.codeInstructions}
        defaultText="Paste in the code that was sent to your Fediverse account. If you did not receive a code, make sure you can accept direct messages."
      />
      <div className={styles.codeInputContainer}>
        <Input
          value={code}
          onChange={e => setCode(e.target.value)}
          className={styles.codeInput}
          placeholder="123456"
          maxLength={6}
        />
        <Button
          type="primary"
          onClick={submitCodePressed}
          disabled={code.length < 6}
          className={styles.submitButton}
        >
          <Translation
            translationKey={Localization.Frontend.FediAuthModal.verifyCode}
            defaultText="Verify Code"
          />
        </Button>
      </div>
    </div>
  );

  const inputAccountStep = (
    <>
      <div>
        <Translation
          translationKey={Localization.Frontend.FediAuthModal.accountLabel}
          defaultText="Your Fediverse Account"
        />
      </div>
      <Input.Search
        addonBefore="@"
        onInput={onInput}
        value={account}
        placeholder="youraccount@yourserver.com"
        status={!valid && account.length > 0 ? 'error' : undefined}
        onSearch={submitAccountPressed}
        enterButton={
          <Button type={valid ? 'primary' : 'default'} disabled={!valid || account.length === 0}>
            <CheckCircleOutlined />
          </Button>
        }
      />
    </>
  );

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
        {verifyingCode ? inputCodeStep : inputAccountStep}
        <Collapse
          ghost
          items={[
            {
              key: 'header',
              label: (
                <Translation
                  translationKey={Localization.Frontend.FediAuthModal.learnMore}
                  defaultText="Learn more about using the Fediverse to authenticate with chat."
                />
              ),
              children: (
                <p>
                  <Translation
                    translationKey={Localization.Frontend.FediAuthModal.explanation}
                    defaultText="You can link your chat identity with your Fediverse identity. Next time you want to use this chat identity you can again go through the Fediverse authentication."
                  />
                </p>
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
