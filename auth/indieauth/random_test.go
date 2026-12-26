package indieauth

import (
	"bytes"
	"errors"
	"strings"
	"testing"
	"testing/iotest"
)

func TestRandStringUsesRandomReader(t *testing.T) {
	var sample [64]byte
	copy(sample[:], []byte{208, 207, 255, 1})
	previousReader := randomReader
	randomReader = bytes.NewReader(sample[:])
	t.Cleanup(func() { randomReader = previousReader })

	got, err := randString(20)
	if err != nil {
		t.Fatalf("randString returned an error: %v", err)
	}
	if want := "Zb" + strings.Repeat("a", 18); got != want {
		t.Fatalf("randString = %q, want %q", got, want)
	}
}

func TestRandStringReturnsRandomSourceError(t *testing.T) {
	wantErr := errors.New("random source unavailable")
	previousReader := randomReader
	randomReader = iotest.ErrReader(wantErr)
	t.Cleanup(func() { randomReader = previousReader })

	got, err := randString(20)
	if got != "" || !errors.Is(err, wantErr) {
		t.Fatalf("randString = (%q, %v), want empty string and %v", got, err, wantErr)
	}
}
