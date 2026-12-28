import { render, waitFor, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import {
  ClientConfigStore,
  clientConfigStateAtom,
  isClientConfigLoadedAtom,
  isChatAvailableSelector,
  serverStatusState,
  accessTokenAtom,
  currentUserAtom,
  chatMessagesAtom,
  visibleChatMessagesSelector,
  appStateAtom,
  websocketServiceAtom,
  fatalErrorStateAtom,
} from '../components/stores/ClientConfigStore';
import { ClientConfigServiceContext } from '../services/client-config-service';
import { ChatServiceContext } from '../services/chat-service';
import { ServerStatusServiceContext } from '../services/status-service';
import WebsocketService from '../services/websocket-service';
import { makeEmptyClientConfig } from '../interfaces/client-config.model';
import { makeEmptyServerStatus, ServerStatus } from '../interfaces/server-status.model';
import { MessageType, SocketEvent } from '../interfaces/socket-events';

type MockSocket = {
  accessToken: string;
  shutdown: jest.Mock;
  handleMessage?: (message: SocketEvent) => void;
  socketConnected?: () => void;
  socketDisconnected?: () => void;
};

// Capture every websocket the store constructs so tests can drive inbound
// events without a real socket.
const mockSockets: MockSocket[] = [];
jest.mock('../services/websocket-service', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(function fakeSocket(this: MockSocket, accessToken: string) {
    this.accessToken = accessToken;
    this.shutdown = jest.fn();
    mockSockets.push(this);
  }),
}));

const hydrationWindow = window as unknown as {
  configHydration?: string;
  statusHydration?: string;
};

const testConfig = { ...makeEmptyClientConfig(), name: 'test server', summary: 'from api' };
const onlineStatus = { ...makeEmptyServerStatus(), online: true, viewerCount: 3 };

type Services = {
  configService: { getConfig: jest.Mock };
  statusService: { getStatus: jest.Mock };
  chatService: { registerUser: jest.Mock; getChatHistory: jest.Mock };
};

const makeServices = (): Services => ({
  configService: { getConfig: jest.fn().mockResolvedValue(testConfig) },
  statusService: { getStatus: jest.fn().mockResolvedValue(onlineStatus) },
  chatService: {
    registerUser: jest.fn().mockResolvedValue({
      id: 'u1',
      accessToken: 'new-token',
      displayName: 'rando',
      displayColor: 2,
    }),
    getChatHistory: jest.fn().mockResolvedValue([]),
  },
});

const renderStore = (services: Services) => {
  const store = createStore();
  render(
    <Provider store={store}>
      <ClientConfigServiceContext.Provider value={services.configService}>
        <ChatServiceContext.Provider value={services.chatService}>
          <ServerStatusServiceContext.Provider value={services.statusService}>
            <ClientConfigStore />
          </ServerStatusServiceContext.Provider>
        </ChatServiceContext.Provider>
      </ClientConfigServiceContext.Provider>
    </Provider>,
  );
  return store;
};

// Hold every response of a service call until the test resolves it.
const deferred = <T,>(call: jest.Mock): ((value: T) => void)[] => {
  const resolvers: ((value: T) => void)[] = [];
  call.mockImplementation(
    () =>
      new Promise<T>(resolve => {
        resolvers.push(resolve);
      }),
  );
  return resolvers;
};

const deferStatuses = (services: Services) =>
  deferred<ServerStatus>(services.statusService.getStatus);

const chatEvent = (id: string, body: string): SocketEvent =>
  ({
    type: MessageType.CHAT,
    id,
    timestamp: new Date(),
    body,
    user: { id: 'u2', displayName: 'someone', displayColor: 1 },
  }) as unknown as SocketEvent;

describe('ClientConfigStore', () => {
  beforeEach(() => {
    localStorage.clear();
    mockSockets.length = 0;
    delete hydrationWindow.configHydration;
    delete hydrationWindow.statusHydration;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { chatAllowOffline: false, chatDisabled: false, available: false },
    { chatAllowOffline: true, chatDisabled: false, available: true },
    { chatAllowOffline: true, chatDisabled: true, available: false },
  ])('hydrates an offline visit with %o', async ({ chatAllowOffline, chatDisabled, available }) => {
    localStorage.setItem('accessToken', 'saved-token');
    hydrationWindow.statusHydration = JSON.stringify(makeEmptyServerStatus());
    hydrationWindow.configHydration = JSON.stringify({
      ...testConfig,
      chatAllowOffline,
      chatDisabled,
    });
    const store = renderStore(makeServices());

    await waitFor(() => expect(store.get(accessTokenAtom)).toBe('saved-token'));
    expect(store.get(appStateAtom)).toMatchObject({
      chatAvailable: available,
      videoAvailable: false,
    });
    expect(store.get(isChatAvailableSelector)).toBe(available);
  });

  it('enables offline chat when API config arrives after status', async () => {
    localStorage.setItem('accessToken', 'saved-token');
    hydrationWindow.statusHydration = JSON.stringify(makeEmptyServerStatus());
    const services = makeServices();
    services.configService.getConfig.mockResolvedValue({ ...testConfig, chatAllowOffline: true });
    const store = renderStore(services);
    expect(store.get(appStateAtom)).toMatchObject({ appLoading: false, chatAvailable: false });

    await waitFor(() => expect(store.get(isChatAvailableSelector)).toBe(true));
    expect(store.get(appStateAtom).videoAvailable).toBe(false);
    act(() => {
      mockSockets[0].handleMessage({ type: MessageType.ERROR_USER_DISABLED } as SocketEvent);
    });
    expect(store.get(isChatAvailableSelector)).toBe(false);
    expect(store.get(appStateAtom).videoAvailable).toBe(false);
  });

  describe('disabled chat user', () => {
    const userInfo = {
      type: MessageType.CONNECTED_USER_INFO,
      id: 'info-1',
      timestamp: new Date(),
      user: { id: 'u1', displayName: 'rando', displayColor: 2, scopes: [] },
    } as unknown as SocketEvent;
    const disabled = { type: MessageType.ERROR_USER_DISABLED } as SocketEvent;

    const startDisabled = async (status: typeof onlineStatus) => {
      localStorage.setItem('accessToken', 'saved-token');
      hydrationWindow.configHydration = JSON.stringify({ ...testConfig, chatAllowOffline: true });
      hydrationWindow.statusHydration = JSON.stringify(status);
      const services = makeServices();
      services.statusService.getStatus.mockResolvedValue(status);
      const store = renderStore(services);
      await waitFor(() => expect(mockSockets).toHaveLength(1));
      const socket = mockSockets[0];
      act(() => {
        socket.socketConnected();
        socket.handleMessage(userInfo);
      });
      expect(store.get(appStateAtom).chatAvailable).toBe(true);
      act(() => socket.handleMessage(disabled));
      expect(store.get(appStateAtom)).toMatchObject({
        chatAvailable: false,
        videoAvailable: status.online,
      });
      return { services, socket, store };
    };

    it.each([onlineStatus, makeEmptyServerStatus()])(
      'stays disabled on a profile update and recovers on a new connection (online=$online)',
      async status => {
        const { socket, store } = await startDisabled(status);

        act(() => socket.handleMessage(userInfo));
        expect(store.get(appStateAtom).chatAvailable).toBe(false);

        act(() => {
          socket.socketConnected();
          socket.handleMessage(disabled);
          socket.handleMessage(userInfo);
        });
        expect(store.get(appStateAtom).chatAvailable).toBe(false);

        act(() => {
          socket.socketConnected();
          socket.handleMessage(userInfo);
        });
        expect(store.get(appStateAtom)).toMatchObject({
          chatAvailable: true,
          videoAvailable: status.online,
        });
      },
    );

    it('follows the stream going offline while disabled', async () => {
      jest.useFakeTimers();
      try {
        const { services, socket, store } = await startDisabled(onlineStatus);
        services.statusService.getStatus.mockResolvedValue(makeEmptyServerStatus());
        await act(async () => {
          await jest.advanceTimersByTimeAsync(5000);
        });
        expect(store.get(appStateAtom)).toMatchObject({
          chatAvailable: false,
          videoAvailable: false,
        });

        act(() => {
          socket.socketConnected();
          socket.handleMessage(userInfo);
        });
        expect(store.get(appStateAtom)).toMatchObject({
          chatAvailable: true,
          videoAvailable: false,
        });
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('chat settings changed by an admin', () => {
    const connectViewer = async (status: ServerStatus) => {
      localStorage.setItem('accessToken', 'saved-token');
      hydrationWindow.configHydration = JSON.stringify(testConfig);
      hydrationWindow.statusHydration = JSON.stringify(status);
      const services = makeServices();
      const store = renderStore(services);
      const poll = async (settings: Partial<ServerStatus>) => {
        services.statusService.getStatus.mockResolvedValue({ ...status, ...settings });
        await act(async () => {
          await jest.advanceTimersByTimeAsync(5000);
        });
      };
      await poll({ chatDisabled: false, chatAllowOffline: false });
      return { poll, services, store };
    };

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('closes chat when it is disabled and reconnects when it is re-enabled', async () => {
      const { poll, services, store } = await connectViewer(onlineStatus);
      expect(mockSockets).toHaveLength(1);
      expect(store.get(isChatAvailableSelector)).toBe(true);

      await poll({ chatDisabled: true, chatAllowOffline: false });
      expect(store.get(clientConfigStateAtom).chatDisabled).toBe(true);
      expect(store.get(isChatAvailableSelector)).toBe(false);
      expect(mockSockets[0].shutdown).toHaveBeenCalledTimes(1);
      expect(store.get(websocketServiceAtom)).toBeNull();

      await poll({ chatDisabled: false, chatAllowOffline: false });
      expect(mockSockets).toHaveLength(2);
      expect(store.get(websocketServiceAtom)).toBe(mockSockets[1]);
      expect(store.get(isChatAvailableSelector)).toBe(true);

      await poll({ chatDisabled: false, chatAllowOffline: false });
      expect(mockSockets).toHaveLength(2);
      expect(services.configService.getConfig).not.toHaveBeenCalled();
    });

    it('follows the offline chat setting without reconnecting', async () => {
      const { poll, store } = await connectViewer(makeEmptyServerStatus());
      expect(store.get(isChatAvailableSelector)).toBe(false);

      await poll({ chatDisabled: false, chatAllowOffline: true });
      expect(store.get(isChatAvailableSelector)).toBe(true);

      await poll({ chatDisabled: false, chatAllowOffline: false });
      expect(store.get(isChatAvailableSelector)).toBe(false);
      expect(mockSockets).toHaveLength(1);
      expect(mockSockets[0].shutdown).not.toHaveBeenCalled();
    });

    it('keeps newer settings from a status when an older config response arrives late', async () => {
      localStorage.setItem('accessToken', 'saved-token');
      hydrationWindow.statusHydration = JSON.stringify(onlineStatus);
      const services = makeServices();
      let resolveConfig: (config: typeof testConfig) => void;
      services.configService.getConfig.mockReturnValue(
        new Promise(resolve => {
          resolveConfig = resolve;
        }),
      );
      services.statusService.getStatus.mockResolvedValue({
        ...onlineStatus,
        chatDisabled: true,
        chatAllowOffline: true,
      });
      const store = renderStore(services);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(store.get(clientConfigStateAtom).chatDisabled).toBe(true);

      await act(async () => {
        resolveConfig({ ...testConfig, chatDisabled: false, chatAllowOffline: false });
      });
      expect(store.get(isClientConfigLoadedAtom)).toBe(true);
      expect(store.get(clientConfigStateAtom)).toMatchObject({
        summary: 'from api',
        chatDisabled: true,
        chatAllowOffline: true,
      });
      expect(mockSockets).toHaveLength(0);
    });

    it('takes the settings from a config requested after a slower status poll', async () => {
      localStorage.setItem('accessToken', 'saved-token');
      hydrationWindow.configHydration = JSON.stringify({
        ...testConfig,
        socketHostOverride: 'not a url',
      });
      hydrationWindow.statusHydration = JSON.stringify(onlineStatus);
      // An invalid host makes the store request the config again after a minute.
      (WebsocketService as unknown as jest.Mock).mockImplementationOnce(() => {
        throw new TypeError('Invalid URL');
      });
      const services = makeServices();
      const statuses = deferStatuses(services);
      const configs = deferred<typeof testConfig>(services.configService.getConfig);
      const store = renderStore(services);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(60000);
      });
      expect(configs).toHaveLength(1);

      await act(async () => {
        statuses[0]({ ...onlineStatus, chatDisabled: false, chatAllowOffline: false });
      });
      await act(async () => {
        configs[0]({ ...testConfig, chatDisabled: true, chatAllowOffline: true });
      });
      expect(store.get(clientConfigStateAtom)).toMatchObject({
        chatDisabled: true,
        chatAllowOffline: true,
      });
    });

    it('ignores the settings of a status poll that a newer poll overtook', async () => {
      localStorage.setItem('accessToken', 'saved-token');
      hydrationWindow.configHydration = JSON.stringify(testConfig);
      hydrationWindow.statusHydration = JSON.stringify(onlineStatus);
      const services = makeServices();
      const statuses = deferStatuses(services);
      const store = renderStore(services);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10000);
      });
      expect(statuses).toHaveLength(2);

      await act(async () => {
        statuses[1]({ ...onlineStatus, chatDisabled: true, chatAllowOffline: true });
      });
      expect(store.get(clientConfigStateAtom).chatDisabled).toBe(true);

      await act(async () => {
        statuses[0]({ ...onlineStatus, chatDisabled: false, chatAllowOffline: false });
      });
      expect(store.get(clientConfigStateAtom)).toMatchObject({
        chatDisabled: true,
        chatAllowOffline: true,
      });
    });
  });

  it('starts chat without a reload once an invalid socket host override is corrected', async () => {
    jest.useFakeTimers();
    try {
      localStorage.setItem('accessToken', 'saved-token');
      hydrationWindow.configHydration = JSON.stringify({
        ...testConfig,
        socketHostOverride: 'not a url',
      });
      hydrationWindow.statusHydration = JSON.stringify(onlineStatus);
      (WebsocketService as unknown as jest.Mock).mockImplementationOnce(() => {
        throw new TypeError('Invalid URL');
      });
      const services = makeServices();
      services.configService.getConfig.mockResolvedValue({
        ...testConfig,
        socketHostOverride: 'https://chat.example.com',
      });
      const store = renderStore(services);
      expect(mockSockets).toHaveLength(0);
      expect(store.get(isChatAvailableSelector)).toBe(false);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(60000);
      });
      expect(mockSockets).toHaveLength(1);
      expect(store.get(websocketServiceAtom)).toBe(mockSockets[0]);
      expect(store.get(isChatAvailableSelector)).toBe(true);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(120000);
      });
      expect(services.configService.getConfig).toHaveBeenCalledTimes(1);
      expect(mockSockets).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([true, false])('respects chatAllowOffline=%s after goodbye', async chatAllowOffline => {
    jest.useFakeTimers();
    try {
      localStorage.setItem('accessToken', 'saved-token');
      hydrationWindow.configHydration = JSON.stringify({ ...testConfig, chatAllowOffline });
      hydrationWindow.statusHydration = JSON.stringify(onlineStatus);
      const services = makeServices();
      services.statusService.getStatus.mockResolvedValue(makeEmptyServerStatus());
      const store = renderStore(services);
      expect(store.get(appStateAtom).videoAvailable).toBe(true);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(store.get(appStateAtom)).toMatchObject({ chatAvailable: true, videoAvailable: false });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(300000);
      });
      expect(store.get(appStateAtom)).toMatchObject({
        chatAvailable: chatAllowOffline,
        videoAvailable: false,
      });

      services.statusService.getStatus.mockResolvedValue(onlineStatus);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(store.get(appStateAtom)).toMatchObject({ chatAvailable: true, videoAvailable: true });
    } finally {
      jest.useRealTimers();
    }
  });

  it('fetches config and status from the API after mount and applies them', async () => {
    const services = makeServices();
    const store = renderStore(services);

    await waitFor(() => expect(store.get(isClientConfigLoadedAtom)).toBe(true));
    expect(services.configService.getConfig).toHaveBeenCalled();
    expect(store.get(clientConfigStateAtom).summary).toBe('from api');

    await waitFor(() => expect(store.get(serverStatusState).online).toBe(true));
    // The app state machine must leave "loading" and reflect the live stream.
    await waitFor(() => expect(store.get(appStateAtom).videoAvailable).toBe(true));
  });

  it('applies server-injected hydration data from the mount effect without hitting the API', async () => {
    // A saved token keeps the registration flow from fetching config too.
    localStorage.setItem('accessToken', 'saved-token');
    hydrationWindow.configHydration = JSON.stringify({ ...testConfig, summary: 'from hydration' });
    hydrationWindow.statusHydration = JSON.stringify(onlineStatus);
    const services = makeServices();
    const store = renderStore(services);

    await waitFor(() => expect(store.get(isClientConfigLoadedAtom)).toBe(true));
    expect(store.get(clientConfigStateAtom).summary).toBe('from hydration');
    expect(store.get(serverStatusState).online).toBe(true);
    await waitFor(() => expect(store.get(appStateAtom).videoAvailable).toBe(true));
    expect(services.configService.getConfig).not.toHaveBeenCalled();
    expect(services.statusService.getStatus).not.toHaveBeenCalled();
  });

  it('falls back to the API when hydration data is malformed', async () => {
    localStorage.setItem('accessToken', 'saved-token');
    hydrationWindow.configHydration = '{this is not json';
    const services = makeServices();
    const store = renderStore(services);

    await waitFor(() => expect(store.get(isClientConfigLoadedAtom)).toBe(true));
    expect(services.configService.getConfig).toHaveBeenCalled();
    expect(store.get(clientConfigStateAtom).summary).toBe('from api');
  });

  it('registers a new chat user and stores the access token', async () => {
    const services = makeServices();
    const store = renderStore(services);

    await waitFor(() => expect(store.get(accessTokenAtom)).toBe('new-token'));
    expect(services.chatService.registerUser).toHaveBeenCalled();
    expect(localStorage.getItem('accessToken')).toBe('new-token');
    expect(store.get(currentUserAtom).displayName).toBe('rando');
  });

  it('refreshes personalized page content after first-time registration when chat is disabled', async () => {
    // Server-rendered hydration delivers the anonymous visitor's config, so
    // the only API config fetch is the post-registration refresh that picks
    // up viewer-personalized plugin content (e.g. a viewer gate's page
    // content keyed to the new access token).
    hydrationWindow.configHydration = JSON.stringify({
      ...testConfig,
      chatDisabled: true,
      extraPageContent: '<p>visitor</p>',
    });
    hydrationWindow.statusHydration = JSON.stringify(makeEmptyServerStatus());
    const services = makeServices();
    services.configService.getConfig.mockResolvedValue({
      ...testConfig,
      chatDisabled: true,
      extraPageContent: '<p>registered viewer</p>',
    });
    const store = renderStore(services);

    await waitFor(() => {
      expect(store.get(clientConfigStateAtom).extraPageContent).toBe('<p>registered viewer</p>');
    });
    expect(services.chatService.registerUser).toHaveBeenCalledTimes(1);
    expect(services.configService.getConfig).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('accessToken')).toBe('new-token');
  });

  it('reuses a saved access token instead of re-registering', async () => {
    localStorage.setItem('accessToken', 'saved-token');
    const services = makeServices();
    const store = renderStore(services);

    await waitFor(() => expect(store.get(accessTokenAtom)).toBe('saved-token'));
    expect(services.chatService.registerUser).not.toHaveBeenCalled();
  });

  it('starts the websocket with the access token once config is loaded', async () => {
    const services = makeServices();
    const store = renderStore(services);

    await waitFor(() => expect(mockSockets).toHaveLength(1));
    const socket = mockSockets[0];
    expect(socket.accessToken).toBe('new-token');
    expect(store.get(websocketServiceAtom)).toBe(socket);
    expect(typeof socket.handleMessage).toBe('function');
  });

  it('appends incoming chat messages to chat state', async () => {
    const services = makeServices();
    const store = renderStore(services);
    await waitFor(() => expect(mockSockets).toHaveLength(1));

    const message = chatEvent('msg-1', 'hello');
    act(() => mockSockets[0].handleMessage(message));

    expect(store.get(chatMessagesAtom)).toHaveLength(1);
    expect(store.get(chatMessagesAtom)[0]).toBe(message);
  });

  it('hides and re-shows messages on visibility updates', async () => {
    const services = makeServices();
    const store = renderStore(services);
    await waitFor(() => expect(mockSockets).toHaveLength(1));
    const socket = mockSockets[0];

    act(() => {
      socket.handleMessage(chatEvent('msg-1', 'one'));
      socket.handleMessage(chatEvent('msg-2', 'two'));
    });

    const visibility = (visible: boolean) =>
      ({
        type: MessageType.VISIBILITY_UPDATE,
        id: 'vis-1',
        timestamp: new Date(),
        visible,
        ids: ['msg-1'],
      }) as unknown as SocketEvent;

    act(() => socket.handleMessage(visibility(false)));
    expect(store.get(visibleChatMessagesSelector).map(m => m.id)).toEqual(['msg-2']);

    act(() => socket.handleMessage(visibility(true)));
    expect(store.get(visibleChatMessagesSelector).map(m => m.id)).toEqual(['msg-1', 'msg-2']);
  });

  it('re-registers when the server rejects the saved token', async () => {
    localStorage.setItem('accessToken', 'stale-token');
    const services = makeServices();
    const store = renderStore(services);
    await waitFor(() => expect(mockSockets).toHaveLength(1));
    const socket = mockSockets[0];
    expect(socket.accessToken).toBe('stale-token');

    act(() =>
      socket.handleMessage({
        type: MessageType.ERROR_NEEDS_REGISTRATION,
        id: 'err-1',
        timestamp: new Date(),
      }),
    );

    expect(socket.shutdown).toHaveBeenCalled();
    await waitFor(() => expect(store.get(accessTokenAtom)).toBe('new-token'));
    expect(localStorage.getItem('accessToken')).toBe('new-token');
    expect(services.chatService.registerUser).toHaveBeenCalled();
    await waitFor(() => expect(mockSockets).toHaveLength(2));
    expect(mockSockets[1].accessToken).toBe('new-token');
  });

  it('surfaces a fatal error when the server is unreachable', async () => {
    const services = makeServices();
    services.configService.getConfig.mockRejectedValue(new Error('down'));
    services.statusService.getStatus.mockRejectedValue(new Error('down'));
    const store = renderStore(services);

    await waitFor(() => expect(store.get(fatalErrorStateAtom)).not.toBeNull());
    expect(store.get(fatalErrorStateAtom).title).toBe('Unable to reach Owncast server');
  });
});
