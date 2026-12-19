package chat

import (
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"

	"github.com/owncast/owncast/models"
	"github.com/owncast/owncast/persistence/chatmessagerepository"
	"github.com/owncast/owncast/persistence/configrepository"
	"github.com/owncast/owncast/persistence/userrepository"
	"github.com/owncast/owncast/persistence/webhookrepository"
	"github.com/owncast/owncast/services/chat/events"
	"github.com/owncast/owncast/services/datastore"
	"github.com/owncast/owncast/services/webhooks"
	"github.com/owncast/owncast/utils"
)

type offlineChatUsers struct{ userrepository.UserRepository }

func (offlineChatUsers) GetUserByToken(string) *models.User {
	return &models.User{ID: "sender", DisplayName: "Sender"}
}

type offlineChatMessages struct {
	chatmessagerepository.ChatMessageRepository
	saved []events.UserMessageEvent
}

func (m *offlineChatMessages) SaveUserMessage(event events.UserMessageEvent) {
	m.saved = append(m.saved, event)
}

func TestUserMessageSentOffline(t *testing.T) {
	ds, err := datastore.SetupPersistence(":memory:", t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ds.DB.Close() })
	cfg := configrepository.New(ds)
	if cfg.GetChatAllowOffline() {
		t.Fatal("offline chat should default to disabled")
	}

	recent := &utils.NullTime{Time: time.Now().Add(-2 * time.Minute), Valid: true}
	old := &utils.NullTime{Time: time.Now().Add(-30 * time.Minute), Valid: true}
	for _, tc := range []struct {
		name         string
		online       bool
		disconnected *utils.NullTime
		allowOffline bool
		disabled     bool
		wantMessages int
	}{
		{"online/off", true, old, false, false, 1},
		{"online/on", true, old, true, false, 1},
		{"grace/off", false, recent, false, false, 1},
		{"grace/on", false, recent, true, false, 1},
		{"expired/off", false, old, false, false, 0},
		{"expired/on", false, old, true, false, 1},
		{"never disconnected/off", false, nil, false, false, 1},
		{"never disconnected/on", false, nil, true, false, 1},
		{"globally disabled", false, old, true, true, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if err := cfg.SetChatAllowOffline(tc.allowOffline); err != nil {
				t.Fatal(err)
			}
			if err := cfg.SetChatDisabled(tc.disabled); err != nil {
				t.Fatal(err)
			}
			status := func() models.Status {
				return models.Status{Online: tc.online, LastDisconnectTime: tc.disconnected}
			}
			messages := &offlineChatMessages{}
			observer := &Client{Id: 2, send: make(chan []byte, 2)}
			s := &Service{
				clients:                 map[uint]*Client{observer.Id: observer},
				getStatus:               status,
				configRepository:        cfg,
				userRepository:          offlineChatUsers{},
				chatMessageRepository:   messages,
				chatMessagesSentCounter: prometheus.NewGauge(prometheus.GaugeOpts{Name: "test_messages"}),
				webhooks: webhooks.New(webhooks.Deps{
					GetStatus:         status,
					ConfigRepository:  cfg,
					WebhookRepository: webhookrepository.New(ds),
				}),
			}
			s.userMessageSent(chatClientEvent{client: &Client{Id: 1}, data: []byte(`{"body":"hello"}`)})
			if got := len(observer.send); got != tc.wantMessages {
				t.Errorf("broadcast %d messages, want %d", got, tc.wantMessages)
			}
			if got := len(messages.saved); got != tc.wantMessages {
				t.Errorf("saved %d messages, want %d", got, tc.wantMessages)
			}
		})
	}
}
