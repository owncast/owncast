package logging

import (
	"math"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"testing"

	log "github.com/sirupsen/logrus"
)

// A previous run that dies mid-rotation can leave rotatelogs _lock and
// _symlink staging files behind, which block every future rotation of that
// log. Verify startup cleanup removes them without touching real log files.
func TestRemoveStaleRotationFiles(t *testing.T) {
	dir := t.TempDir()
	logPath := filepath.Join(dir, "transcoder.log")

	staleFiles := []string{
		"transcoder.log.202607020000_lock",
		"transcoder.log.202607020000.1_lock",
		"transcoder.log.202607020000_symlink",
	}
	keepFiles := []string{
		"transcoder.log.202607020000",
		"transcoder.log.202607020000.1",
		"owncast.log.202607020000_lock",
	}

	for _, name := range append(append([]string{}, staleFiles...), keepFiles...) {
		if err := os.WriteFile(filepath.Join(dir, name), nil, 0o600); err != nil {
			t.Fatalf("unable to create test file %s: %v", name, err)
		}
	}

	removeStaleRotationFiles(logPath)

	for _, name := range staleFiles {
		if _, err := os.Stat(filepath.Join(dir, name)); !os.IsNotExist(err) {
			t.Errorf("stale rotation file %s should have been removed", name)
		}
	}

	for _, name := range keepFiles {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Errorf("file %s should not have been removed: %v", name, err)
		}
	}
}

func TestLogPages(t *testing.T) {
	l := &OCLogger{}
	if entries, total := l.EntriesPage(0, 50); entries == nil || len(entries) != 0 || total != 0 {
		t.Fatalf("empty window: entries %v, total %d", entries, total)
	}

	// Use identical timestamps to check insertion order independently of time.
	for i, level := range []log.Level{log.InfoLevel, log.WarnLevel, log.DebugLevel, log.ErrorLevel, log.InfoLevel} {
		if err := l.Fire(&log.Entry{Level: level, Message: strconv.Itoa(i)}); err != nil {
			t.Fatal(err)
		}
	}
	for _, tc := range []struct {
		read                 func(int, int) ([]log.Entry, int)
		offset, limit, total int
		want                 []string
	}{
		{l.EntriesPage, 0, 2, 5, []string{"4", "3"}},
		{l.EntriesPage, 2, 2, 5, []string{"2", "1"}},
		{l.EntriesPage, 4, 2, 5, []string{"0"}},
		{l.EntriesPage, 5, 2, 5, nil},
		{l.EntriesPage, math.MaxInt, 2, 5, nil},
		{l.WarningsPage, 0, 1, 2, []string{"3"}},
		{l.WarningsPage, 1, 2, 2, []string{"1"}},
		{l.WarningsPage, 2, 1, 2, nil},
	} {
		page, total := tc.read(tc.offset, tc.limit)
		if total != tc.total || len(page) != len(tc.want) {
			t.Fatalf("offset %d: got %d of %d, want %d of %d", tc.offset, len(page), total, len(tc.want), tc.total)
		}
		for i, want := range tc.want {
			if page[i].Message != want {
				t.Fatalf("offset %d entry %d: got %q, want %q", tc.offset, i, page[i].Message, want)
			}
		}
	}
}

func TestLogPageWindow(t *testing.T) {
	l := &OCLogger{}
	for i := 0; i < MaxLogEntries+2; i++ {
		if err := l.Fire(&log.Entry{Level: log.WarnLevel, Message: strconv.Itoa(i)}); err != nil {
			t.Fatal(err)
		}
	}
	for _, read := range []func(int, int) ([]log.Entry, int){l.EntriesPage, l.WarningsPage} {
		page, total := read(0, MaxLogEntries)
		if total != MaxLogEntries || len(page) != total {
			t.Fatalf("got %d of %d entries", len(page), total)
		}
		for i, entry := range page {
			if entry.Message != strconv.Itoa(MaxLogEntries+1-i) {
				t.Fatalf("entry %d: got %q", i, entry.Message)
			}
		}
	}
}

func TestConcurrentLogPages(t *testing.T) {
	l := &OCLogger{}
	var wg sync.WaitGroup
	wg.Go(func() {
		for i := 0; i < 2*MaxLogEntries; i++ {
			if err := l.Fire(&log.Entry{Level: log.WarnLevel}); err != nil {
				t.Error(err)
			}
		}
	})
	for _, read := range []func(int, int) ([]log.Entry, int){l.EntriesPage, l.WarningsPage} {
		wg.Go(func() {
			for i := 0; i < MaxLogEntries; i++ {
				page, total := read(1, 5)
				if len(page) != min(5, max(0, total-1)) {
					t.Errorf("inconsistent snapshot: got %d entries, total %d", len(page), total)
				}
			}
		})
	}
	wg.Wait()
}
