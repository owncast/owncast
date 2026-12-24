package chat

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/owncast/owncast/models"
	"github.com/owncast/owncast/persistence/configrepository"
	"github.com/owncast/owncast/persistence/userrepository"
	"github.com/owncast/owncast/services/chat/events"
)

type fakeEventsConfigRepo struct {
	configrepository.ConfigRepository
	forbiddenUsernames []string
}

func (f fakeEventsConfigRepo) GetForbiddenUsernameList() []string {
	return f.forbiddenUsernames
}

type fakeEventsUserRepo struct {
	userrepository.UserRepository
	userByToken          *models.User
	changeUsernameErr    error
	changeColorErr       error
	changeUsernameCalled bool
	changeColorCalled    bool
	lastUserID           string
	lastUsername         string
	lastColor            int
}

func (f *fakeEventsUserRepo) IsDisplayNameAvailable(string) (bool, error) {
	return true, nil
}

func (f *fakeEventsUserRepo) GetUserByToken(string) *models.User {
	return f.userByToken
}

func (f *fakeEventsUserRepo) ChangeUsername(userID string, username string) error {
	f.changeUsernameCalled = true
	f.lastUserID = userID
	f.lastUsername = username
	return f.changeUsernameErr
}

func (f *fakeEventsUserRepo) ChangeUserColor(userID string, color int) error {
	f.changeColorCalled = true
	f.lastUserID = userID
	f.lastColor = color
	return f.changeColorErr
}

func drainPayloads(t *testing.T, ch chan []byte) []map[string]any {
	t.Helper()

	var payloads []map[string]any
	for len(ch) > 0 {
		raw := <-ch
		var decoded map[string]any
		if err := json.Unmarshal(raw, &decoded); err != nil {
			t.Fatalf("failed to decode outbound payload %q: %v", string(raw), err)
		}
		payloads = append(payloads, decoded)
	}
	return payloads
}

func newTestEventsService(userRepo userrepository.UserRepository) (*Service, *Client, *Client) {
	client := &Client{
		Id:          1,
		accessToken: "token-1",
		User: &models.User{
			ID:           "u1",
			DisplayName:  "OriginalName",
			DisplayColor: 2,
		},
		send: make(chan []byte, 8),
	}
	observer := &Client{
		Id: 2,
		User: &models.User{
			ID:          "observer",
			DisplayName: "Observer",
		},
		send: make(chan []byte, 8),
	}

	svc := &Service{
		clients: map[uint]*Client{
			client.Id:   client,
			observer.Id: observer,
		},
		configRepository: fakeEventsConfigRepo{},
		userRepository:   userRepo,
	}
	client.server = svc
	observer.server = svc

	return svc, client, observer
}

func TestUserNameChanged_NilUserDoesNotPanic(t *testing.T) {
	repo := &fakeEventsUserRepo{userByToken: nil}
	svc, client, observer := newTestEventsService(repo)

	body, err := json.Marshal(events.NameChangeEvent{NewName: "NewName"})
	if err != nil {
		t.Fatalf("marshal event: %v", err)
	}

	svc.userNameChanged(chatClientEvent{client: client, data: body})

	if repo.changeUsernameCalled {
		t.Fatalf("ChangeUsername should not be called when user lookup returns nil")
	}
	if client.User.DisplayName != "OriginalName" {
		t.Fatalf("client DisplayName = %q, want %q", client.User.DisplayName, "OriginalName")
	}
	if len(observer.send) != 0 {
		t.Fatalf("observer received %d broadcast messages, want 0", len(observer.send))
	}

	payloads := drainPayloads(t, client.send)
	var sawAction, sawUserInfo bool
	for _, p := range payloads {
		switch p["type"] {
		case events.ChatActionSent:
			sawAction = true
		case events.ConnectedUserInfo:
			sawUserInfo = true
			userMap, ok := p["user"].(map[string]any)
			if !ok || userMap["displayName"] != "OriginalName" {
				t.Fatalf("ConnectedUserInfo user = %#v, want displayName OriginalName", p["user"])
			}
		}
	}
	if !sawAction || !sawUserInfo {
		t.Fatalf("expected ChatActionSent and ConnectedUserInfo, got payloads: %#v", payloads)
	}
}

func TestUserNameChanged_ChangeUsernameErrorDoesNotBroadcast(t *testing.T) {
	repo := &fakeEventsUserRepo{
		userByToken: &models.User{
			ID:           "db-u1",
			DisplayName:  "OriginalName",
			DisplayColor: 2,
		},
		changeUsernameErr: errors.New("db write failed"),
	}
	svc, client, observer := newTestEventsService(repo)

	body, err := json.Marshal(events.NameChangeEvent{NewName: "NewName"})
	if err != nil {
		t.Fatalf("marshal event: %v", err)
	}

	svc.userNameChanged(chatClientEvent{client: client, data: body})

	if !repo.changeUsernameCalled {
		t.Fatalf("expected ChangeUsername to be called")
	}
	if repo.lastUserID != "db-u1" {
		t.Fatalf("ChangeUsername called with userID %q, want %q", repo.lastUserID, "db-u1")
	}
	if client.User.DisplayName != "OriginalName" {
		t.Fatalf("client DisplayName = %q, want %q", client.User.DisplayName, "OriginalName")
	}
	if len(observer.send) != 0 {
		t.Fatalf("observer received %d broadcast messages on failed ChangeUsername, want 0", len(observer.send))
	}

	payloads := drainPayloads(t, client.send)
	var sawAction, sawUserInfo bool
	for _, p := range payloads {
		switch p["type"] {
		case events.ChatActionSent:
			sawAction = true
		case events.ConnectedUserInfo:
			sawUserInfo = true
			userMap, ok := p["user"].(map[string]any)
			if !ok || userMap["displayName"] != "OriginalName" {
				t.Fatalf("ConnectedUserInfo user = %#v, want displayName OriginalName", p["user"])
			}
		}
	}
	if !sawAction || !sawUserInfo {
		t.Fatalf("expected ChatActionSent and ConnectedUserInfo, got payloads: %#v", payloads)
	}
}

func TestUserColorChanged_ChangeUserColorErrorDoesNotMutateClient(t *testing.T) {
	repo := &fakeEventsUserRepo{
		changeColorErr: errors.New("db write failed"),
	}
	svc, client, _ := newTestEventsService(repo)

	body, err := json.Marshal(events.ColorChangeEvent{NewColor: 5})
	if err != nil {
		t.Fatalf("marshal event: %v", err)
	}

	svc.userColorChanged(chatClientEvent{client: client, data: body})

	if !repo.changeColorCalled {
		t.Fatalf("expected ChangeUserColor to be called")
	}
	if client.User.DisplayColor != 2 {
		t.Fatalf("client DisplayColor = %d, want 2", client.User.DisplayColor)
	}

	payloads := drainPayloads(t, client.send)
	if len(payloads) != 1 || payloads[0]["type"] != events.ConnectedUserInfo {
		t.Fatalf("expected single ConnectedUserInfo payload, got %#v", payloads)
	}
	userMap, ok := payloads[0]["user"].(map[string]any)
	if !ok || userMap["displayColor"] != float64(2) {
		t.Fatalf("ConnectedUserInfo user = %#v, want displayColor 2", payloads[0]["user"])
	}
}

func TestUserColorChanged_Success(t *testing.T) {
	repo := &fakeEventsUserRepo{}
	svc, client, _ := newTestEventsService(repo)

	body, err := json.Marshal(events.ColorChangeEvent{NewColor: 5})
	if err != nil {
		t.Fatalf("marshal event: %v", err)
	}

	svc.userColorChanged(chatClientEvent{client: client, data: body})

	if !repo.changeColorCalled || repo.lastColor != 5 {
		t.Fatalf("ChangeUserColor called=%v color=%d, want true, 5", repo.changeColorCalled, repo.lastColor)
	}
	if client.User.DisplayColor != 5 {
		t.Fatalf("client DisplayColor = %d, want 5", client.User.DisplayColor)
	}

	payloads := drainPayloads(t, client.send)
	if len(payloads) != 1 || payloads[0]["type"] != events.ConnectedUserInfo {
		t.Fatalf("expected single ConnectedUserInfo payload, got %#v", payloads)
	}
	userMap, ok := payloads[0]["user"].(map[string]any)
	if !ok || userMap["displayColor"] != float64(5) {
		t.Fatalf("ConnectedUserInfo user = %#v, want displayColor 5", payloads[0]["user"])
	}
}
