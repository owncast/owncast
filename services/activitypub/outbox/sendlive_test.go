package outbox

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"

	"github.com/owncast/owncast/config"
	"github.com/owncast/owncast/db"
	"github.com/owncast/owncast/persistence/configrepository"
	"github.com/owncast/owncast/services/activitypub/apmodels"
	"github.com/owncast/owncast/services/activitypub/persistence"
	"github.com/owncast/owncast/services/activitypub/persistence/followersrepository"
	"github.com/owncast/owncast/services/activitypub/workerpool"
	"github.com/owncast/owncast/services/datastore"
)

func TestSendLiveKeepsUnicodeTags(t *testing.T) {
	directory := t.TempDir()
	ds, err := datastore.SetupPersistence(filepath.Join(directory, "owncast.db"), directory)
	if err != nil {
		t.Fatalf("set up persistence: %v", err)
	}
	t.Cleanup(func() { _ = ds.DB.Close() })

	configRepo := configrepository.New(ds)
	if err := configRepo.SetServerURL("https://example.com"); err != nil {
		t.Fatal(err)
	}
	if err := configRepo.SetFederationGoLiveMessage("I've gone live!"); err != nil {
		t.Fatal(err)
	}
	if err := configRepo.SetServerMetadataTags([]string{"música", "ゲーム", "live_coding", "has space!", "!!!"}); err != nil {
		t.Fatal(err)
	}

	svc := New(Deps{
		Persistence:      persistence.New(ds, nil),
		Workerpool:       workerpool.New(workerpool.Deps{WorkerPoolSize: 1, Datastore: ds}),
		Followers:        followersrepository.New(ds),
		ConfigRepository: configRepo,
		Builder:          apmodels.New(apmodels.Deps{ConfigRepository: configRepo}),
		Config:           &config.Config{TempDir: directory},
	})

	if err := svc.SendLive(); err != nil {
		t.Fatalf("SendLive: %v", err)
	}

	rows, err := ds.GetQueries().GetOutboxWithOffset(context.Background(), db.GetOutboxWithOffsetParams{Limit: 10, Offset: 0})
	if err != nil {
		t.Fatalf("read saved post: %v", err)
	}
	if len(rows) != 1 {
		t.Fatalf("outbox has %d posts; want 1", len(rows))
	}
	value := string(rows[0])

	var note struct {
		ID      string `json:"id"`
		Content string `json:"content"`
	}
	if err := json.Unmarshal(rows[0], &note); err != nil {
		t.Fatalf("decode saved post: %v", err)
	}
	saved, err := ds.GetQueries().GetObjectFromOutboxByIRI(context.Background(), note.ID)
	if err != nil {
		t.Fatalf("read saved post by IRI: %v", err)
	}
	if !saved.LiveNotification.Valid || !saved.LiveNotification.Bool {
		t.Error("saved post is not flagged as a live notification")
	}

	for _, want := range []string{"#música", "#ゲーム", "#live_coding", "#hasspace"} {
		if !strings.Contains(value, want) {
			t.Errorf("saved post missing %q: %s", want, value)
		}
	}
	if strings.Contains(note.Content, `tags/"`) {
		t.Errorf("post content links an empty hashtag: %s", note.Content)
	}
	for _, bad := range []string{"#msica", "#livecoding", "tags/\""} {
		if strings.Contains(value, bad) {
			t.Errorf("saved post contains %q: %s", bad, value)
		}
	}
}
