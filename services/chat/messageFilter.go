package chat

import (
	"strings"

	goaway "github.com/TwiN/go-away"
	"golang.org/x/net/html"
)

// ChatMessageFilter is a allow/deny chat message filter.
type ChatMessageFilter struct{}

// NewMessageFilter will return an instance of the chat message filter.
func NewMessageFilter() *ChatMessageFilter {
	return &ChatMessageFilter{}
}

func normalizeMessageForFilter(message string) string {
	tokenizer := html.NewTokenizer(strings.NewReader(message))
	var normalized strings.Builder

	for {
		switch tokenizer.Next() {
		case html.TextToken:
			normalized.WriteString(tokenizer.Token().Data)
		case html.ErrorToken:
			return strings.Map(normalizeFilterSpace, normalized.String())
		}
	}
}

func normalizeFilterSpace(character rune) rune {
	switch character {
	case '\u00a0', '\u200b', '\u200c', '\u200d', '\ufeff':
		return ' '
	default:
		return character
	}
}

// Allow will test if this message should be allowed to be sent.
func (*ChatMessageFilter) Allow(message string) bool {
	return !goaway.IsProfane(message) && !goaway.IsProfane(normalizeMessageForFilter(message))
}
