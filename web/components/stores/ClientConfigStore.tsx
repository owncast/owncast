import { FC, useContext, useEffect, useRef, useState } from 'react';
import { atom, useAtom, useSetAtom } from 'jotai';
import { useMachine } from '@xstate/react';
import { makeEmptyClientConfig, ClientConfig } from '../../interfaces/client-config.model';
import { ClientConfigServiceContext } from '../../services/client-config-service';
import { ChatServiceContext } from '../../services/chat-service';
import WebsocketService from '../../services/websocket-service';
import { ChatMessage } from '../../interfaces/chat-message.model';
import { CurrentUser } from '../../interfaces/current-user';
import { ServerStatus, makeEmptyServerStatus } from '../../interfaces/server-status.model';
import appStateModel, {
  AppStateEvent,
  AppStateOptions,
  makeEmptyAppState,
  metaForSnapshot,
} from './application-state';
import { setLocalStorage, getLocalStorage } from '../../utils/localStorage';
import { getDisplayNameFromQuery } from '../../utils/displayNameValidation';
import {
  ConnectedClientInfoEvent,
  MessageType,
  ChatEvent,
  NameChangeEvent,
  MessageVisibilityEvent,
  SocketEvent,
} from '../../interfaces/socket-events';
import { handleConnectedClientInfoMessage } from './eventhandlers/connected-client-info-handler';
import { ServerStatusServiceContext } from '../../services/status-service';
import { handleNameChangeEvent } from './eventhandlers/handleNameChangeEvent';
import { DisplayableError } from '../../types/displayable-error';

const SERVER_STATUS_POLL_DURATION = 5000;
const FAILED_CHAT_CONFIG_REFRESH_DURATION = 60000;

// Helper to safely parse hydration data injected into the page by the Owncast
// server (see ServerRenderedHydration). Read from a mount effect, never during
// render: the statically-exported HTML was built with empty config/status, so
// initializing state from this data during hydration makes React's first
// render differ from the server HTML (React errors #418/#423/#425).
// Returns both the config and whether parsing succeeded.
const getInitialConfig = (): { config: ClientConfig; success: boolean } => {
  if (typeof window !== 'undefined' && (window as any).configHydration) {
    try {
      const parsed = JSON.parse((window as any).configHydration);
      if (parsed) {
        return { config: parsed, success: true };
      }
    } catch (e) {
      console.error('Error parsing config hydration during init', e);
    }
  }
  return { config: makeEmptyClientConfig(), success: false };
};

const getInitialStatus = (): { status: ServerStatus; success: boolean } => {
  if (typeof window !== 'undefined' && (window as any).statusHydration) {
    try {
      const parsed = JSON.parse((window as any).statusHydration);
      if (parsed) {
        return { status: parsed, success: true };
      }
    } catch (e) {
      console.error('Error parsing status hydration during init', e);
    }
  }
  return { status: makeEmptyServerStatus(), success: false };
};

const ACCESS_TOKEN_KEY = 'accessToken';

let serverStatusRefreshPoll: ReturnType<typeof setInterval>;
let hasBeenModeratorNotified = false;
let hasWebsocketDisconnected = false;

const serverConnectivityError = `Cannot connect to the Owncast service. Please check your internet connection and verify this Owncast server is running.`;

// Server status is what gets updated such as viewer count, durations,
// stream title, online/offline state, etc.
// Starts empty to match the statically-exported HTML; hydration data and API
// polls fill it in after mount.
export const serverStatusState = atom<ServerStatus>(makeEmptyServerStatus());

// The config that comes from the API.
// Starts empty to match the statically-exported HTML; hydration data or the
// API fills it in after mount.
export const clientConfigStateAtom = atom(makeEmptyClientConfig());

// Whether the client config has been populated, via hydration or the API.
// Consumers that must not act on default config values (like the player,
// whose video.js options are init-only) gate on this.
export const isClientConfigLoadedAtom = atom<boolean>(false);

// The `null as T` casts below matter: this project compiles without
// strictNullChecks, so a bare null would match jotai's read-function
// overload and produce a read-only atom instead of a writable one.
export const accessTokenAtom = atom<string>(null as string);

export const currentUserAtom = atom<CurrentUser>(null as CurrentUser);

export const chatMessagesAtom = atom<ChatMessage[]>([]);

export const chatAuthenticatedAtom = atom<boolean>(false);

// Stores chat input draft to preserve text across mobile/desktop mode switches
export const chatInputDraftAtom = atom<string>('');

export const websocketServiceAtom = atom<WebsocketService>(null as WebsocketService);

// Starts in the "loading" app state to match the statically-exported HTML;
// the hydration mount effect in ClientConfigStore transitions it to
// online/offline immediately after mount.
export const appStateAtom = atom<AppStateOptions>(makeEmptyAppState());

export const isMobileAtom = atom<boolean | undefined>(undefined as boolean | undefined);

export const isVideoPlayingAtom = atom<boolean>(false);

export const fatalErrorStateAtom = atom<DisplayableError>(null as DisplayableError);

export const clockSkewAtom = atom<Number>(0.0);

const removedMessageIdsAtom = atom<string[]>([]);

export const isChatAvailableSelector = atom(get => {
  const state: AppStateOptions = get(appStateAtom);
  const accessToken: string = get(accessTokenAtom);
  return Boolean(accessToken && state.chatAvailable && !hasWebsocketDisconnected);
});

// The requested state of chat in the UI
export enum ChatState {
  VISIBLE, // Chat is open (the default state when the stream is online)
  HIDDEN, // Chat is hidden
  POPPED_OUT, // Chat is playing in a popout window
  EMBEDDED, // This window is opened at /embed/chat/readwrite/
}

export const chatStateAtom = atom<ChatState>(
  (() => {
    // XXX Somehow, `window` is undefined here, even though this runs in client
    const window = globalThis;
    return window?.location?.pathname === '/embed/chat/readwrite/'
      ? ChatState.EMBEDDED
      : ChatState.VISIBLE;
  })(),
);

// We display in an "online/live" state as long as video is actively playing.
// Even during the time where technically the server has said it's no longer
// live, however the last few seconds of video playback is still taking place.
export const isOnlineSelector = atom(get => {
  const state: AppStateOptions = get(appStateAtom);
  const isVideoPlaying: boolean = get(isVideoPlayingAtom);
  return state.videoAvailable || isVideoPlaying;
});

export const visibleChatMessagesSelector = atom<ChatMessage[]>(get => {
  const messages: ChatMessage[] = get(chatMessagesAtom);
  const removedIds: string[] = get(removedMessageIdsAtom);
  return messages.filter(message => !removedIds.includes(message.id));
});

export const ClientConfigStore: FC = () => {
  const ClientConfigService = useContext(ClientConfigServiceContext);
  const ChatService = useContext(ChatServiceContext);
  const ServerStatusService = useContext(ServerStatusServiceContext);

  const [appState, appStateSend, appStateService] = useMachine(appStateModel);
  const [currentUser, setCurrentUser] = useAtom(currentUserAtom);
  const [chatUserDisabled, setChatUserDisabled] = useState(false);
  // The chat socket could not be created, e.g. from an invalid host override.
  const [chatStartFailed, setChatStartFailed] = useState(false);
  // True from a socket opening until the server accepts or rejects the user.
  const awaitingUserInfo = useRef(false);
  // Config and status responses both carry the chat settings and can arrive out
  // of order, so number the requests and keep the settings of the newest one.
  const lastSettingsRequest = useRef(0);
  const appliedSettingsRequest = useRef(0);
  const setChatAuthenticated = useSetAtom(chatAuthenticatedAtom);
  const [clientConfig, setClientConfig] = useAtom(clientConfigStateAtom);
  const setServerStatus = useSetAtom(serverStatusState);
  const setClockSkew = useSetAtom(clockSkewAtom);
  const setChatMessages = useSetAtom(chatMessagesAtom);
  const [accessToken, setAccessToken] = useAtom(accessTokenAtom);
  const setAppState = useSetAtom(appStateAtom);
  const setGlobalFatalErrorMessage = useSetAtom(fatalErrorStateAtom);
  const setWebsocketService = useSetAtom(websocketServiceAtom);
  const setHiddenMessageIds = useSetAtom(removedMessageIdsAtom);
  const [hasLoadedConfig, setHasLoadedConfig] = useAtom(isClientConfigLoadedAtom);

  let ws: WebsocketService;

  const setGlobalFatalError = (title: string, message: string) => {
    setGlobalFatalErrorMessage({
      title,
      message,
    });
  };
  const sendEvent = (events: string[]) => {
    // xstate v5 sends single event objects, so fan out the batch.
    events.forEach(event => appStateSend({ type: event }));
  };

  const handleStatusChange = (status: ServerStatus) => {
    if (appState.matches('loading')) {
      const events = [AppStateEvent.Loaded];
      if (status.online) {
        events.push(AppStateEvent.Online);
      } else {
        events.push(AppStateEvent.Offline);
      }
      sendEvent(events);
      return;
    }

    if (status.online && appState.matches('ready')) {
      sendEvent([AppStateEvent.Online]);
    } else if (!status.online && !appState.matches({ ready: 'offline' })) {
      sendEvent([AppStateEvent.Offline]);
    }
  };

  const startSettingsRequest = () => {
    lastSettingsRequest.current += 1;
    return lastSettingsRequest.current;
  };

  // Returns false when a request started later has already set the chat settings.
  const claimChatSettings = (request: number) => {
    if (request < appliedSettingsRequest.current) {
      return false;
    }
    appliedSettingsRequest.current = request;
    return true;
  };

  const updateClientConfig = async () => {
    const request = startSettingsRequest();
    try {
      const config = await ClientConfigService.getConfig();
      const keepChatSettings = !claimChatSettings(request);
      setClientConfig(({ chatDisabled, chatAllowOffline }) =>
        keepChatSettings ? { ...config, chatDisabled, chatAllowOffline } : config,
      );
      setGlobalFatalErrorMessage(null);
      setHasLoadedConfig(true);
    } catch (error) {
      setGlobalFatalError('Unable to reach Owncast server', serverConnectivityError);
      console.error(`ClientConfigService -> getConfig() ERROR: \n`, error);
    }
  };

  // The config is only fetched once, so changes an admin makes to these
  // settings reach connected viewers through the status poll.
  const applyChatSettings = ({ chatDisabled, chatAllowOffline }: ServerStatus, request: number) => {
    if (chatDisabled === undefined || chatAllowOffline === undefined) {
      return;
    }
    if (!claimChatSettings(request)) {
      return;
    }
    setClientConfig(current =>
      current.chatDisabled === chatDisabled && current.chatAllowOffline === chatAllowOffline
        ? current
        : { ...current, chatDisabled, chatAllowOffline },
    );
  };

  const updateServerStatus = async () => {
    const request = startSettingsRequest();
    try {
      const status = await ServerStatusService.getStatus();
      handleStatusChange(status);
      setServerStatus(status);
      applyChatSettings(status, request);

      const { serverTime } = status;

      const clockSkew = new Date(serverTime).getTime() - Date.now();
      setClockSkew(clockSkew);

      setGlobalFatalErrorMessage(null);
    } catch (error) {
      sendEvent([AppStateEvent.Fail]);
      setGlobalFatalError('Unable to reach Owncast server', serverConnectivityError);
      console.error(`serverStatusState -> getStatus() ERROR: \n`, error);
    }
  };

  const handleUserRegistration = async (optionalDisplayName?: string) => {
    const savedAccessToken = getLocalStorage(ACCESS_TOKEN_KEY);
    if (savedAccessToken) {
      setAccessToken(savedAccessToken);

      return;
    }

    try {
      sendEvent([AppStateEvent.NeedsRegister]);
      const response = await ChatService.registerUser(optionalDisplayName);
      const { accessToken: newAccessToken, displayName: newDisplayName, displayColor } = response;
      if (!newAccessToken) {
        return;
      }

      setCurrentUser({
        ...currentUser,
        displayName: newDisplayName,
        displayColor,
      });
      setAccessToken(newAccessToken);
      setLocalStorage(ACCESS_TOKEN_KEY, newAccessToken);
      await updateClientConfig();
    } catch (e) {
      sendEvent([AppStateEvent.Fail]);
      console.error(`ChatService -> registerUser() ERROR: \n${e}`);
    }
  };

  const resetAndReAuth = () => {
    setLocalStorage(ACCESS_TOKEN_KEY, '');
    setAccessToken(null);
    ws?.shutdown();
    setWebsocketService(null);
    ws = null;
    handleUserRegistration();
  };

  const handleMessageVisibilityChange = (message: MessageVisibilityEvent) => {
    const { ids, visible } = message;
    if (visible) {
      setHiddenMessageIds(currentState => currentState.filter(id => !ids.includes(id)));
    } else {
      setHiddenMessageIds(currentState => [...currentState, ...ids]);
    }
  };

  const handleSocketDisconnect = () => {
    hasWebsocketDisconnected = true;
  };

  const handleSocketConnected = () => {
    hasWebsocketDisconnected = false;
    awaitingUserInfo.current = true;
  };

  const handleMessage = (message: SocketEvent) => {
    switch (message.type) {
      case MessageType.ERROR_NEEDS_REGISTRATION:
        resetAndReAuth();
        break;
      case MessageType.CONNECTED_USER_INFO:
        // The first one on a new socket means the server accepted the user, so
        // someone re-enabled since can chat again. Later ones are only profile
        // updates and may still arrive on a socket the server is closing.
        if (awaitingUserInfo.current) {
          awaitingUserInfo.current = false;
          setChatUserDisabled(false);
        }
        handleConnectedClientInfoMessage(
          message as ConnectedClientInfoEvent,
          setChatAuthenticated,
          setCurrentUser,
        );
        if (message as ChatEvent) {
          const m = new ChatEvent(message);
          if (!hasBeenModeratorNotified && m.user?.isModerator) {
            setChatMessages(currentState => [...currentState, message as ChatEvent]);
            hasBeenModeratorNotified = true;
          }
        }

        break;
      case MessageType.CHAT:
        setChatMessages(currentState => [...currentState, message as ChatEvent]);
        break;
      case MessageType.NAME_CHANGE:
        handleNameChangeEvent(message as NameChangeEvent, setChatMessages, setCurrentUser);
        break;
      case MessageType.USER_JOINED:
        setChatMessages(currentState => [...currentState, message as ChatEvent]);
        break;
      case MessageType.USER_PARTED:
        setChatMessages(currentState => [...currentState, message as ChatEvent]);
        break;
      case MessageType.SYSTEM:
        setChatMessages(currentState => [...currentState, message as ChatEvent]);
        break;
      case MessageType.CHAT_ACTION:
        setChatMessages(currentState => [...currentState, message as ChatEvent]);
        break;
      case MessageType.FEDIVERSE_ENGAGEMENT_FOLLOW:
        setChatMessages(currentState => [...currentState, message as unknown as ChatMessage]);
        break;
      case MessageType.FEDIVERSE_ENGAGEMENT_LIKE:
        setChatMessages(currentState => [...currentState, message as unknown as ChatMessage]);
        break;
      case MessageType.FEDIVERSE_ENGAGEMENT_REPOST:
        setChatMessages(currentState => [...currentState, message as unknown as ChatMessage]);
        break;
      case MessageType.VISIBILITY_UPDATE:
        handleMessageVisibilityChange(message as MessageVisibilityEvent);
        break;
      case MessageType.ERROR_USER_DISABLED:
        console.log('User has been disabled');
        awaitingUserInfo.current = false;
        setChatUserDisabled(true);
        break;
      default:
        console.error('Unknown socket message type: ', message.type);
    }
  };

  const getChatHistory = async () => {
    try {
      const messages = await ChatService.getChatHistory(accessToken);
      if (messages) {
        setChatMessages(currentState => [...currentState, ...messages]);
      }
    } catch (error) {
      console.error(`ChatService -> getChatHistory() ERROR: \n${error}`);
    }
  };

  const stopChat = () => {
    if (!ws) {
      return;
    }
    ws.shutdown();
    ws = null;
    hasWebsocketDisconnected = false;
    setWebsocketService(null);
  };

  const startChat = async () => {
    try {
      stopChat();

      const { socketHostOverride } = clientConfig;

      // Get a copy of the browser location without #fragments.
      const location = window.location.origin + window.location.pathname;
      const host = socketHostOverride || location;

      ws = new WebsocketService(accessToken, '/ws', host);
      ws.handleMessage = handleMessage;
      ws.socketDisconnected = handleSocketDisconnect;
      ws.socketConnected = handleSocketConnected;
      setWebsocketService(ws);
      setChatStartFailed(false);
    } catch (error) {
      console.error(`ChatService -> startChat() ERROR: \n${error}`);
      setChatStartFailed(true);
    }
  };

  // Apply the server-injected hydration data (window.configHydration /
  // window.statusHydration) after mount. This fills in real config and
  // status without waiting on an API round trip, while keeping React's
  // hydration pass identical to the statically-exported HTML.
  useEffect(() => {
    const { config, success: hasHydratedConfig } = getInitialConfig();
    const { status, success: hasHydratedStatus } = getInitialStatus();

    if (hasHydratedConfig) {
      setClientConfig(config);
      setHasLoadedConfig(true);
    } else {
      updateClientConfig();
    }

    // If the URL includes a ?displayname=xyz query param, use it as the
    // proposed display name when registering a new chat user (the server may
    // sanitize or override it). It has no effect if the visitor has
    // previously registered (an access token is already saved).
    handleUserRegistration(getDisplayNameFromQuery(window.location.search));

    if (hasHydratedStatus) {
      handleStatusChange(status);
      setServerStatus(status);
      if (status.serverTime) {
        const clockSkew = new Date(status.serverTime).getTime() - Date.now();
        setClockSkew(clockSkew);
      }
    } else {
      updateServerStatus();
    }

    clearInterval(serverStatusRefreshPoll);
    serverStatusRefreshPoll = setInterval(() => {
      updateServerStatus();
    }, SERVER_STATUS_POLL_DURATION);

    return () => {
      clearInterval(serverStatusRefreshPoll);
    };
  }, []);

  useEffect(() => {
    if (clientConfig.chatDisabled) {
      return;
    }

    if (!accessToken) {
      return;
    }

    if (!hasLoadedConfig) {
      return;
    }

    if (ws) {
      return;
    }

    startChat();

    // Close the socket when chat gets disabled, so that re-enabling it starts
    // from a new connection.
    return stopChat;
  }, [hasLoadedConfig, accessToken, clientConfig.chatDisabled, clientConfig.socketHostOverride]);

  // Creating the socket only fails on bad config, so look for a corrected host
  // override, which starts chat again through the effect above.
  useEffect(() => {
    if (!chatStartFailed) {
      return;
    }
    const refresh = setInterval(updateClientConfig, FAILED_CHAT_CONFIG_REFRESH_DURATION);
    return () => clearInterval(refresh);
  }, [chatStartFailed]);

  useEffect(() => {
    if (accessToken) {
      getChatHistory();
    }
  }, [accessToken]);

  const chatDisabled = clientConfig.chatDisabled || chatUserDisabled || chatStartFailed;
  const allowOffline = Boolean(clientConfig.chatAllowOffline);
  useEffect(() => {
    const applySnapshot = state => {
      const meta = metaForSnapshot(state);
      if (chatDisabled) {
        meta.chatAvailable = false;
      } else if (state.matches({ ready: 'offline' })) {
        meta.chatAvailable = allowOffline;
      }
      setAppState(meta);
    };
    const subscription = appStateService.subscribe(applySnapshot);
    // Sync the current snapshot too: the hydration effect above runs first
    // and can transition the machine (e.g. straight to online) before this
    // subscription attaches. xstate v4's onTransition also fired on every
    // event, transition or not, which papered over that ordering; v5's
    // subscribe only fires on real transitions.
    applySnapshot(appStateService.getSnapshot());
    return () => subscription.unsubscribe();
  }, [appStateService, allowOffline, chatDisabled, setAppState]);

  return null;
};
