package chat

import (
	"testing"
)

func TestFiltering(t *testing.T) {
	filter := NewMessageFilter()

	filteredTestMessages := []string{
		"Hello, fucking world!",
		"Suck my dick",
		"Eat my ass",
		"fuck this shit",
		"@$$h073",
		"F   u   C  k th1$ $h!t",
		"u r fag",
		"fucking sucks",
	}

	unfilteredTestMessages := []string{
		"bass fish",
		"assumptions",
	}

	for _, m := range filteredTestMessages {
		result := filter.Allow(m)
		if result {
			t.Errorf("%s should be seen as a filtered profane message", m)
		}
	}

	for _, m := range unfilteredTestMessages {
		result := filter.Allow(m)
		if !result {
			t.Errorf("%s should not be filtered", m)
		}
	}
}

func TestFilteringNormalizesRenderedText(t *testing.T) {
	filter := NewMessageFilter()
	testCases := []struct {
		name string
		raw  string
		want string
	}{
		{name: "space entity", raw: "but&#32;its", want: "but its"},
		{name: "letter entity", raw: "bu&#116; its", want: "but its"},
		{name: "empty tag", raw: "but i<b></b>ts", want: "but its"},
		{name: "comment", raw: "but i<!-- -->ts", want: "but its"},
		{name: "tag around letter", raw: "but i<span>t</span>s", want: "but its"},
		{name: "zero width entity", raw: "but i&#8203;ts", want: "but i ts"},
		{name: "zero width character", raw: "but i\u200bts", want: "but i ts"},
		{name: "non-breaking space", raw: "but&nbsp;its", want: "but its"},
		{name: "unterminated encoded tag", raw: `&lt;a fuck`, want: "<a fuck"},
		{name: "markdown emphasis", raw: "bu**t** its", want: "bu**t** its"},
	}

	for _, testCase := range testCases {
		t.Run(testCase.name, func(t *testing.T) {
			if got := normalizeMessageForFilter(testCase.raw); got != testCase.want {
				t.Fatalf("normalizeMessageForFilter(%q) = %q, want %q", testCase.raw, got, testCase.want)
			}
			if filter.Allow(testCase.raw) {
				t.Fatalf("Allow(%q) = true, want false", testCase.raw)
			}
		})
	}
}

func TestFilteringRetainsRawCheckForUnterminatedMarkup(t *testing.T) {
	if NewMessageFilter().Allow(`&lt;a fuck`) {
		t.Fatal("Allow(`&lt;a fuck`) = true, want false")
	}
}
