package admin

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	log "github.com/sirupsen/logrus"

	"github.com/owncast/owncast/logging"
	"github.com/owncast/owncast/webserver/router/middleware"
)

func TestLogHandlers(t *testing.T) {
	previous := logging.Logger
	t.Cleanup(func() { logging.Logger = previous })
	logging.Logger = &logging.OCLogger{}
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	for i := 0; i < 51; i++ {
		level := log.InfoLevel
		if i == 1 {
			level = log.WarnLevel
		}
		if err := logging.Logger.Fire(&log.Entry{Level: level, Time: now, Message: strconv.Itoa(i)}); err != nil {
			t.Fatal(err)
		}
	}

	for _, tc := range []struct {
		handler      middleware.PaginatedHandlerFunc
		query        string
		total, count int
		first, level string
	}{
		{GetLogs, "", 51, 50, "50", "info"},
		{GetLogs, "?offset=50", 51, 1, "0", "info"},
		{GetWarnings, "", 1, 1, "1", "warning"},
		{GetWarnings, "?offset=1", 1, 0, "", ""},
	} {
		w := httptest.NewRecorder()
		middleware.HandlePagination(tc.handler)(w, httptest.NewRequest(http.MethodGet, "/"+tc.query, nil))
		var body struct {
			Total   int
			Results []logsResponse
		}
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if w.Code != http.StatusOK || body.Total != tc.total || body.Results == nil || len(body.Results) != tc.count {
			t.Fatalf("unexpected page: %d %s", w.Code, w.Body)
		}
		if tc.count > 0 && body.Results[0] != (logsResponse{Time: now, Message: tc.first, Level: tc.level}) {
			t.Fatalf("unexpected first entry: %+v", body.Results[0])
		}
	}
}

func TestInvalidLogPagination(t *testing.T) {
	for _, query := range []string{"offset=-1", "limit=0", "limit=-1", "limit=501"} {
		w := httptest.NewRecorder()
		middleware.HandlePagination(GetLogs)(w, httptest.NewRequest(http.MethodGet, "/?"+query, nil))
		if w.Code != http.StatusBadRequest {
			t.Errorf("%s: got %d, want 400", query, w.Code)
		}
	}
}
