package admin

import (
	"net/http"
	"time"

	log "github.com/sirupsen/logrus"

	"github.com/owncast/owncast/logging"
	webutils "github.com/owncast/owncast/webserver/utils"
)

// GetLogs returns a page of all log levels.
func GetLogs(offset, limit int, w http.ResponseWriter, _ *http.Request) {
	writeLogs(w, offset, limit, logging.Logger.EntriesPage)
}

// GetWarnings returns a page of warnings and more severe entries.
func GetWarnings(offset, limit int, w http.ResponseWriter, _ *http.Request) {
	writeLogs(w, offset, limit, logging.Logger.WarningsPage)
}

func writeLogs(w http.ResponseWriter, offset, limit int, readPage func(int, int) ([]log.Entry, int)) {
	if offset < 0 || limit < 1 || limit > logging.MaxLogEntries {
		webutils.WriteSimpleResponse(w, false, "invalid log pagination parameters")
		return
	}

	entries, total := readPage(offset, limit)
	results := make([]logsResponse, len(entries))
	for i := range entries {
		results[i] = fromEntry(&entries[i])
	}

	webutils.WriteResponse(w, webutils.PaginatedResponse{Results: results, Total: total})
}

type logsResponse struct {
	Time    time.Time `json:"time"`
	Message string    `json:"message"`
	Level   string    `json:"level"`
}

func fromEntry(e *log.Entry) logsResponse {
	return logsResponse{
		Message: e.Message,
		Level:   e.Level.String(),
		Time:    e.Time,
	}
}
