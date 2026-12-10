import { FC } from 'react';
import { OwncastLogo } from '../../common/OwncastLogo/OwncastLogo';
import styles from './Noscript.module.scss';
import { Translation } from '../Translation/Translation';
import { Localization } from '../../../types/localization';

export const Noscript: FC = () => (
  <noscript className={styles.noscript}>
    <div className={styles.scrollContainer}>
      <div className={styles.content}>
        <OwncastLogo className={styles.logo} />
        <br />
        <p>
          <Translation
            translationKey={Localization.Frontend.Noscript.poweredBy}
            defaultText="This website is powered by <a href='https://owncast.online' rel='noopener noreferrer' target='_blank'>Owncast</a>."
          />
        </p>
        <p>
          <Translation
            translationKey={Localization.Frontend.Noscript.javascriptRequired}
            defaultText="Owncast uses JavaScript for playing the HTTP Live Streaming (HLS) video, and its chat client. But your web browser does not seem to support JavaScript, or you have it disabled."
          />
        </p>
        <p>
          <Translation
            translationKey={Localization.Frontend.Noscript.bestExperience}
            defaultText="For the best experience, you should use a different browser with JavaScript support. If you have disabled JavaScript in your browser, you can re-enable it."
          />
        </p>
        <h2>
          <Translation
            translationKey={Localization.Frontend.Noscript.watchTitle}
            defaultText="How can I watch this stream without JavaScript?"
          />
        </h2>
        <p>
          <Translation
            translationKey={Localization.Frontend.Noscript.watchDescription}
            defaultText="You can open the URL of this website in your media player (such as <a href='https://mpv.io' rel='noopener noreferrer' target='_blank'>mpv</a> or <a href='https://www.videolan.org/vlc/' rel='noopener noreferrer' target='_blank'>VLC</a>) to watch the stream."
          />
        </p>
        <h2>
          <Translation
            translationKey={Localization.Frontend.Noscript.chatTitle}
            defaultText="How can I chat with the others without JavaScript?"
          />
        </h2>
        <p>
          <Translation
            translationKey={Localization.Frontend.Noscript.chatDescription}
            defaultText="Currently, there is no option to use the chat without JavaScript."
          />
        </p>
      </div>
    </div>
  </noscript>
);
