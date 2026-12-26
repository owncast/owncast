package indieauth

import (
	"crypto/rand"
	"io"
)

const letterBytes = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

var randomReader io.Reader = rand.Reader

func randString(n int) (string, error) {
	const randomBufferSize = 64
	const maxUnbiasedByte = byte(256 - (256 % len(letterBytes)))

	result := make([]byte, 0, n)
	randomBytes := make([]byte, randomBufferSize)
	for len(result) < n {
		if _, err := io.ReadFull(randomReader, randomBytes); err != nil {
			return "", err
		}

		for _, randomByte := range randomBytes {
			if randomByte >= maxUnbiasedByte {
				continue
			}
			result = append(result, letterBytes[int(randomByte)%len(letterBytes)])
			if len(result) == n {
				break
			}
		}
	}

	return string(result), nil
}
