package inbox

import (
	"context"
	"crypto/sha256"
	"crypto/sha512"
	"crypto/subtle"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"code.superseriousbusiness.org/activity/streams/vocab"
	"github.com/go-fed/httpsig"
	"github.com/pkg/errors"
	log "github.com/sirupsen/logrus"

	"github.com/owncast/owncast/models"
	"github.com/owncast/owncast/services/activitypub/apmodels"
	"github.com/owncast/owncast/utils"
)

func (s *Service) handle(request apmodels.InboxRequest) {
	keyOwner, err := s.Verify(request.Request, request.Body)
	if err != nil {
		log.Debugln("Error in attempting to verify request", err)
		return
	}
	if keyOwner == nil {
		log.Debugln("Request failed verification")
		return
	}

	if !s.handleVerifiedIngress(request.Request.Context(), request.Body, keyOwner) {
		return
	}

	if err := s.resolver.Resolve(context.Background(), request.Body, s.handleUpdateRequest, s.handleFollowInboxRequest, s.handleLikeRequest, s.handleAnnounceRequest, s.handleUndoInboxRequest, s.handleCreateRequest, s.handleOfferInboxRequest, s.handleAcceptInboxRequest, s.handleRejectInboxRequest, s.handleLeaveInboxRequest, s.handleQuoteRequestInboxRequest); err != nil {
		log.Debugln("resolver error:", err)
	}
}

func (s *Service) handleVerifiedIngress(ctx context.Context, body []byte, keyOwner *url.URL) bool {
	actorIRI, err := actorIRIFromActivity(body)
	if err != nil {
		log.Warnln("rejecting inbound activity: unable to bind actor to signing key:", err)
		return false
	}
	if keyOwner == nil {
		log.Warnf("rejecting inbound activity: actor %q has no signing key owner", actorIRI)
		return false
	}
	if !sameActorIdentity(actorIRI, keyOwner) {
		log.Warnf("rejecting inbound activity: actor %q does not match signing key owner %q", actorIRI, keyOwner.String())
		return false
	}

	payload := append(json.RawMessage(nil), body...)
	s.publishFediverseEvent(ctx, models.FediverseActivity, payload)
	return true
}

// actorIRIFromActivity extracts the top-level "actor" IRI from a raw inbound
// ActivityPub activity. The actor may be a string IRI, an object with an "id",
// or an array of either; the first usable IRI is returned.
func actorIRIFromActivity(body []byte) (string, error) {
	var envelope struct {
		Actor json.RawMessage `json:"actor"`
	}
	if err := json.Unmarshal(body, &envelope); err != nil {
		return "", errors.Wrap(err, "unable to parse activity body")
	}
	return iriFromRawActor(envelope.Actor)
}

func iriFromRawActor(raw json.RawMessage) (string, error) {
	if len(raw) == 0 {
		return "", errors.New("activity has no actor")
	}

	var asString string
	if err := json.Unmarshal(raw, &asString); err == nil {
		if asString == "" {
			return "", errors.New("actor IRI is empty")
		}
		return asString, nil
	}

	var asObject struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(raw, &asObject); err == nil && asObject.ID != "" {
		return asObject.ID, nil
	}

	var asArray []json.RawMessage
	if err := json.Unmarshal(raw, &asArray); err == nil && len(asArray) > 0 {
		return iriFromRawActor(asArray[0])
	}

	return "", errors.New("unable to determine actor IRI from activity")
}

// sameActorIdentity reports whether the activity actor IRI and the verified key
// owner identify the same actor after URL normalization.
func sameActorIdentity(actorIRI string, keyOwner *url.URL) bool {
	actor, err := url.Parse(actorIRI)
	return err == nil && sameNormalizedIRI(actor, keyOwner)
}

func sameNormalizedIRI(left, right *url.URL) bool {
	if left == nil || right == nil {
		return false
	}

	normalizedLeft, err := utils.CanonicalizeURL(*left)
	if err != nil {
		return false
	}
	normalizedRight, err := utils.CanonicalizeURL(*right)
	if err != nil {
		return false
	}

	return normalizedLeft.String() == normalizedRight.String()
}

// maxRequestDateAge / maxRequestDateSkew bound how far an inbound request's
// signed Date may be from now. The window is generous to tolerate clock skew
// and delivery/queue delay while still limiting how long a captured,
// validly-signed request can be replayed.
const (
	maxRequestDateAge  = 1 * time.Hour
	maxRequestDateSkew = 1 * time.Hour
)

// requestDateWithinTolerance checks that a present, parseable Date header is
// recent. It is intentionally lenient: a missing or unparseable Date is not an
// error (to avoid rejecting otherwise-valid federation from senders that omit
// or format it unusually). Senders that sign a standard Date — Owncast,
// Mastodon, etc. — get replay bounding because the signed Date can't be altered
// without invalidating the signature.
func requestDateWithinTolerance(request *http.Request) error {
	dateHeader := request.Header.Get("Date")
	if dateHeader == "" {
		return nil
	}

	sent, err := http.ParseTime(dateHeader)
	if err != nil {
		log.Debugln("inbound request has an unparseable Date header, skipping freshness check:", dateHeader)
		return nil
	}

	now := time.Now()
	if now.Sub(sent) > maxRequestDateAge {
		return fmt.Errorf("request Date is too old (possible replay): %s", dateHeader)
	}
	if sent.Sub(now) > maxRequestDateSkew {
		return fmt.Errorf("request Date is too far in the future: %s", dateHeader)
	}

	return nil
}

func signedHeaders(signature string) (map[string]struct{}, error) {
	headers := make(map[string]struct{})
	for _, component := range strings.Split(signature, ",") {
		kv := strings.SplitN(strings.TrimSpace(component), "=", 2)
		if len(kv) != 2 {
			return nil, errors.New("malformed HTTP signature parameter")
		}
		if strings.EqualFold(kv[0], "headers") {
			for _, header := range strings.Fields(strings.Trim(kv[1], "\"")) {
				headers[strings.ToLower(header)] = struct{}{}
			}
			return headers, nil
		}
	}
	return headers, nil
}

func verifyRequestBody(request *http.Request, body []byte) error {
	digest := request.Header.Get("Digest")
	if digest == "" {
		return errors.New("request body digest is missing or malformed")
	}

	for _, candidate := range strings.Split(digest, ",") {
		parts := strings.SplitN(strings.TrimSpace(candidate), "=", 2)
		if len(parts) != 2 {
			continue
		}

		var actual []byte
		switch strings.ToUpper(strings.TrimSpace(parts[0])) {
		case "SHA-256":
			sum := sha256.Sum256(body)
			actual = sum[:]
		case "SHA-512":
			sum := sha512.Sum512(body)
			actual = sum[:]
		default:
			continue
		}

		expected, err := base64.StdEncoding.DecodeString(strings.TrimSpace(parts[1]))
		if err == nil && subtle.ConstantTimeCompare(actual, expected) == 1 {
			return nil
		}
	}

	return errors.New("request body digest does not match")
}

func (s *Service) publishedSigningKeyPEM(ctx context.Context, publicKeyID, actorIRI *url.URL, resolvedKey vocab.W3IDSecurityV1PublicKey) (string, error) {
	var publishedKey vocab.W3IDSecurityV1PublicKey
	readActor := func(actor apmodels.ExternalEntity) error {
		if id := actor.GetJSONLDId(); id == nil || !sameNormalizedIRI(actorIRI, id.Get()) {
			return errors.New("resolved actor ID does not match signing key owner")
		}
		publishedKey = findPublishedSigningKey(actor.GetW3IDSecurityV1PublicKey(), publicKeyID, resolvedKey)
		return nil
	}

	err := s.resolver.ResolveIRI(
		ctx, actorIRI.String(),
		func(_ context.Context, actor vocab.ActivityStreamsPerson) error { return readActor(actor) },
		func(_ context.Context, actor vocab.ActivityStreamsService) error { return readActor(actor) },
		func(_ context.Context, actor vocab.ActivityStreamsApplication) error { return readActor(actor) },
	)
	if err != nil {
		return "", errors.Wrap(err, "failed to resolve signing key owner actor")
	}
	if publishedKey == nil {
		return "", errors.New("signing key ID is not published by its owner actor")
	}
	if owner := publishedKey.GetW3IDSecurityV1Owner(); owner == nil || !sameNormalizedIRI(actorIRI, owner.Get()) {
		return "", errors.New("published key owner does not match actor ID")
	}
	return apmodels.GetPublicKeyPem(publishedKey)
}

func findPublishedSigningKey(keys vocab.W3IDSecurityV1PublicKeyProperty, publicKeyID *url.URL, resolvedKey vocab.W3IDSecurityV1PublicKey) vocab.W3IDSecurityV1PublicKey {
	if keys == nil {
		return nil
	}
	for iter := keys.Begin(); iter != keys.End(); iter = iter.Next() {
		switch {
		case iter.IsW3IDSecurityV1PublicKey():
			if keyID := iter.Get().GetJSONLDId(); keyID != nil && sameNormalizedIRI(publicKeyID, keyID.Get()) {
				return iter.Get()
			}
		case iter.IsIRI() && sameNormalizedIRI(publicKeyID, iter.GetIRI()):
			// Verify resolved this key and used its owner to fetch this actor.
			if keyID := resolvedKey.GetJSONLDId(); keyID != nil && sameNormalizedIRI(publicKeyID, keyID.Get()) {
				return resolvedKey
			}
		}
	}
	return nil
}

// Verify validates the HTTP signature of an inbound request against the
// signing actor's public key and checks it against blocked domains/actors. On
// success it returns the verified key owner's actor IRI (used by the caller to
// bind the activity's actor to its signer); on failure it returns a nil IRI
// and an error.
// nolint: cyclop
func (s *Service) Verify(request *http.Request, body []byte) (*url.URL, error) {
	verifier, err := httpsig.NewVerifier(request)
	if err != nil {
		return nil, errors.Wrap(err, "failed to create key verifier for request")
	}
	pubKeyID, err := url.Parse(verifier.KeyId())
	if err != nil {
		return nil, errors.Wrap(err, "failed to parse key to get key ID")
	}

	// Force federation only via servers using https.
	if pubKeyID.Scheme != "https" {
		return nil, errors.New("federated servers must use https: " + pubKeyID.String())
	}

	signature := request.Header.Get("signature")
	if signature == "" {
		return nil, errors.New("http signature header not found in request")
	}
	signed, err := signedHeaders(signature)
	if err != nil {
		return nil, err
	}
	for _, required := range []string{httpsig.RequestTarget, "host", "date", "digest"} {
		if _, ok := signed[strings.ToLower(required)]; !ok {
			return nil, errors.Errorf("http signature does not sign required header %q", required)
		}
	}
	if err := verifyRequestBody(request, body); err != nil {
		return nil, err
	}

	var algorithmString string
	signatureComponents := strings.Split(signature, ",")
	for _, component := range signatureComponents {
		kv := strings.SplitN(strings.TrimSpace(component), "=", 2)
		if len(kv) == 2 && strings.EqualFold(strings.TrimSpace(kv[0]), "algorithm") {
			algorithmString = kv[1]
			break
		}
	}
	algorithmString = strings.Trim(algorithmString, "\"")
	if algorithmString == "" {
		return nil, errors.New("Unable to determine algorithm to verify request")
	}

	// Inbox workers run after the HTTP response. Share one lookup budget across both fetches.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(request.Context()), 8*time.Second)
	defer cancel()
	publicKey, err := s.resolver.GetResolvedPublicKeyFromIRI(ctx, pubKeyID.String())
	if err != nil {
		return nil, errors.Wrap(err, "failed to resolve actor from IRI to fetch key")
	}

	var publicKeyActorIRI *url.URL
	if ownerProp := publicKey.GetW3IDSecurityV1Owner(); ownerProp != nil {
		publicKeyActorIRI = ownerProp.Get()
	}

	if publicKeyActorIRI == nil {
		return nil, errors.New("public key has no owner")
	}
	if publicKeyActorIRI.Scheme != pubKeyID.Scheme {
		return nil, errors.New("public key owner must use HTTPS")
	}

	if !strings.EqualFold(pubKeyID.Hostname(), publicKeyActorIRI.Hostname()) {
		return nil, fmt.Errorf("public key host does not match key owner host")
	}

	// Test to see if the actor is in the list of blocked federated domains.
	if s.isBlockedDomain(publicKeyActorIRI.Hostname()) {
		return nil, errors.New("domain is blocked")
	}

	// If actor is specifically blocked, then fail validation.
	if blocked, err := s.isBlockedActor(publicKeyActorIRI); err != nil || blocked {
		return nil, err
	}

	key, err := s.publishedSigningKeyPEM(ctx, pubKeyID, publicKeyActorIRI, publicKey)
	if err != nil {
		return nil, err
	}
	block, _ := pem.Decode([]byte(key))
	if block == nil {
		log.Errorln("failed to parse PEM block containing the public key")
		return nil, errors.New("failed to parse PEM block containing the public key")
	}

	parsedKey, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		log.Errorln("failed to parse DER encoded public key: " + err.Error())
		return nil, errors.Wrap(err, "failed to parse DER encoded public key")
	}

	algos := []httpsig.Algorithm{
		httpsig.Algorithm(algorithmString), // try stated algorithm first then other common algorithms
		httpsig.RSA_SHA256,                 // <- used by almost all fedi software
		httpsig.RSA_SHA512,
	}

	// The verifier will verify the Digest in addition to the HTTP signature
	triedAlgos := make(map[httpsig.Algorithm]error)
	for _, algorithm := range algos {
		if _, tried := triedAlgos[algorithm]; !tried {
			err := verifier.Verify(parsedKey, algorithm)
			if err == nil {
				// Bound replay of captured, validly-signed requests: a replayed
				// capture carries its original (signed) Date, so reject ones
				// outside a tolerance window.
				if dateErr := requestDateWithinTolerance(request); dateErr != nil {
					return nil, dateErr
				}
				return publicKeyActorIRI, nil
			}
			triedAlgos[algorithm] = err
		}
	}

	return nil, fmt.Errorf("http signature verification error(s) for: %s: %+v", pubKeyID.String(), triedAlgos)
}

func (s *Service) isBlockedDomain(domain string) bool {
	blockedDomains := s.configRepository.GetBlockedFederatedDomains()

	for _, blockedDomain := range blockedDomains {
		if strings.Contains(domain, blockedDomain) {
			return true
		}
	}

	return false
}

func (s *Service) isBlockedActor(actorIRI *url.URL) (bool, error) {
	blockedactor, err := s.followers.GetByIRI(actorIRI.String())

	if blockedactor != nil && blockedactor.DisabledAt != nil {
		return true, errors.Wrap(err, "remote actor is blocked")
	}

	return false, nil
}
