package geoip

import (
	"os"
	"path/filepath"
	"testing"
)

// chdirTemp moves the test into a fresh temporary directory, so the relative
// data/ paths resolve there and never touch a real database.
func chdirTemp(t *testing.T) string {
	t.Helper()

	dir := t.TempDir()
	t.Chdir(dir)
	if err := os.Mkdir("data", 0o755); err != nil {
		t.Fatal(err)
	}

	return dir
}

func touch(t *testing.T, path string) {
	t.Helper()

	if err := os.WriteFile(path, []byte{}, 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestFindGeoIPDatabasePath(t *testing.T) {
	tests := []struct {
		name    string
		present []string
		want    string
	}{
		{
			name: "no database keeps the GeoLite2 path",
			want: "data/GeoLite2-City.mmdb",
		},
		{
			name:    "GeoLite2 only",
			present: []string{"data/GeoLite2-City.mmdb"},
			want:    "data/GeoLite2-City.mmdb",
		},
		{
			name:    "IP2Location LITE DB11 only",
			present: []string{"data/IP2LOCATION-LITE-DB11.MMDB"},
			want:    "data/IP2LOCATION-LITE-DB11.MMDB",
		},
		{
			name:    "IP2Location DB11 only",
			present: []string{"data/IP2LOCATION-DB11.MMDB"},
			want:    "data/IP2LOCATION-DB11.MMDB",
		},
		{
			name:    "GeoLite2 wins when both are present",
			present: []string{"data/IP2LOCATION-LITE-DB11.MMDB", "data/GeoLite2-City.mmdb"},
			want:    "data/GeoLite2-City.mmdb",
		},
		{
			name:    "LITE wins over the commercial file name",
			present: []string{"data/IP2LOCATION-DB11.MMDB", "data/IP2LOCATION-LITE-DB11.MMDB"},
			want:    "data/IP2LOCATION-LITE-DB11.MMDB",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			chdirTemp(t)
			for _, path := range tt.present {
				touch(t, path)
			}

			if got := findGeoIPDatabasePath(); got != tt.want {
				t.Errorf("findGeoIPDatabasePath() = %q, want %q", got, tt.want)
			}
		})
	}
}

// TestGetGeoFromIPWithIP2LocationDatabase runs only when
// IP2LOCATION_TEST_DB11_MMDB points at an IP2Location DB11 MMDB file, because
// the database is not part of this repository.
func TestGetGeoFromIPWithIP2LocationDatabase(t *testing.T) {
	src := os.Getenv("IP2LOCATION_TEST_DB11_MMDB")
	if src == "" {
		t.Skip("IP2LOCATION_TEST_DB11_MMDB is not set")
	}

	data, err := os.ReadFile(src)
	if err != nil {
		t.Fatal(err)
	}

	dir := chdirTemp(t)
	if err := os.WriteFile(filepath.Join(dir, "data", "IP2LOCATION-LITE-DB11.MMDB"), data, 0o644); err != nil {
		t.Fatal(err)
	}

	client := NewClient()

	geo := client.GetGeoFromIP("8.8.8.8")
	if geo == nil {
		t.Fatal("GetGeoFromIP(8.8.8.8) = nil, want geo details")
	}
	if geo.CountryCode != "US" {
		t.Errorf("CountryCode = %q, want %q", geo.CountryCode, "US")
	}
	if geo.RegionName == "" || geo.RegionName == "Unknown" {
		t.Errorf("RegionName = %q, want a region", geo.RegionName)
	}
	if geo.TimeZone == "" {
		t.Error("TimeZone is empty, want a time zone")
	}
	t.Logf("8.8.8.8 -> %+v", *geo)

	geo = client.GetGeoFromIP("2001:4860:4860::8888")
	if geo == nil || geo.CountryCode != "US" {
		t.Errorf("GetGeoFromIP(2001:4860:4860::8888) = %+v, want country US", geo)
	}
}

func TestGetGeoFromIPWithoutDatabase(t *testing.T) {
	chdirTemp(t)

	if geo := NewClient().GetGeoFromIP("8.8.8.8"); geo != nil {
		t.Errorf("GetGeoFromIP() = %+v, want nil without a database", geo)
	}
}
