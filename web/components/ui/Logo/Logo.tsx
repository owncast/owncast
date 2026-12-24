import { FC } from 'react';
import { useTranslation } from 'next-export-i18n';
import styles from './Logo.module.scss';
import { Localization } from '../../../types/localization';

export type LogoProps = {
  src: string;
};

export const Logo: FC<LogoProps> = ({ src }) => {
  const { t } = useTranslation();
  return (
    <div className={styles.root}>
      <div className={styles.container}>
        <img
          src={src}
          alt={t(Localization.Frontend.logoAlt)}
          className={styles.image}
          loading="lazy"
        />
      </div>
    </div>
  );
};
