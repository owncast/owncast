package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/owncast/owncast/persistence/configrepository"
	"github.com/owncast/owncast/services/cache"
	"github.com/owncast/owncast/services/stream"
)

func newScraperTestHandlers(t *testing.T, serverURL string) *Handlers {
	t.Helper()
	configRepository := configrepository.New(testDatastore)
	previousURL := configRepository.GetServerURL()
	previousName := configRepository.GetServerName()
	t.Cleanup(func() {
		_ = configRepository.SetServerURL(previousURL)
		_ = configRepository.SetServerName(previousName)
	})
	if err := configRepository.SetServerURL(serverURL); err != nil {
		t.Fatal(err)
	}

	h := &Handlers{
		cache:            cache.New(),
		configRepository: configRepository,
		stream:           &stream.Service{},
	}
	t.Cleanup(h.cache.Stop)
	return h
}

func requestScraperPage(t *testing.T, h *Handlers, url string) string {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, url, nil)
	req.Header.Set("User-Agent", "Mastodon")
	response := httptest.NewRecorder()
	h.IndexHandler(response, req)
	if response.Code != http.StatusOK {
		t.Fatalf("status for %s = %d, want %d", url, response.Code, http.StatusOK)
	}
	return response.Body.String()
}

func TestScraperPageUsesRequestHostWithoutServerURL(t *testing.T) {
	h := newScraperTestHandlers(t, "")

	for _, host := range []string{"first.example", "second.example", "first.example"} {
		body := requestScraperPage(t, h, "http://"+host+"/")
		want := `<meta property="og:url" content="http://` + host + `/">`
		if !strings.Contains(body, want) {
			t.Errorf("page for %s does not contain %s", host, want)
		}
	}
}

func TestScraperPageUsesConfiguredServerURL(t *testing.T) {
	h := newScraperTestHandlers(t, "https://stream.example")

	body := requestScraperPage(t, h, "http://other.example/some/index.html")
	for _, want := range []string{
		`<meta property="og:url" content="https://stream.example/">`,
		`<meta property="og:image" content="https://stream.example/logo/external">`,
		`content="https://stream.example/hls/stream.m3u8"`,
	} {
		if !strings.Contains(body, want) {
			t.Errorf("page does not contain %s", want)
		}
	}
	if strings.Contains(body, "other.example") {
		t.Error("page contains the request host")
	}

	// A changed server name shouldn't show up until the cached page expires.
	if err := h.configRepository.SetServerName("Renamed server"); err != nil {
		t.Fatal(err)
	}
	if got := requestScraperPage(t, h, "http://stream.example/"); got != body {
		t.Error("second request was not served from the cache")
	}
}

func TestRequestAcceptsVideo(t *testing.T) {
	tests := []struct {
		name   string
		accept []string
		want   bool
	}{
		{
			name:   "video media type",
			accept: []string{"video/mp4"},
			want:   true,
		},
		{
			name:   "video wildcard with parameters",
			accept: []string{"text/html, video/*; q=0.5"},
			want:   true,
		},
		{
			name:   "HLS media type",
			accept: []string{"application/vnd.apple.mpegurl"},
			want:   true,
		},
		{
			name:   "legacy HLS media type",
			accept: []string{"application/x-mpegURL"},
			want:   true,
		},
		{
			name:   "separate video accept header",
			accept: []string{"text/html", "video/webm"},
			want:   true,
		},
		{
			name:   "unacceptable video media type",
			accept: []string{"video/mp4; q=0"},
			want:   false,
		},
		{
			name:   "invalid quality",
			accept: []string{"video/mp4; q=2"},
			want:   false,
		},
		{
			name:   "web media types",
			accept: []string{"text/html, application/xhtml+xml, image/avif"},
			want:   false,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			for _, accept := range test.accept {
				req.Header.Add("Accept", accept)
			}

			if got := requestAcceptsVideo(req); got != test.want {
				t.Errorf("requestAcceptsVideo() = %v, want %v", got, test.want)
			}
		})
	}
}

func TestIndexHandlerRedirectsVideoRequestToHLS(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Accept", "video/mp4")
	response := httptest.NewRecorder()

	(&Handlers{}).IndexHandler(response, req)

	if response.Code != http.StatusTemporaryRedirect {
		t.Errorf("status = %d, want %d", response.Code, http.StatusTemporaryRedirect)
	}
	if location := response.Header().Get("Location"); location != "/hls/stream.m3u8" {
		t.Errorf("Location = %q, want %q", location, "/hls/stream.m3u8")
	}
}
