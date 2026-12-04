// PKGPATH: gno.land/r/test/z7_bad_params
package z7_bad_params

import (
	"chain"
	"testing"

	"gno.land/p/nt/testutils/v0"
	tamias "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v4"
)

var (
	owner    = testutils.TestAddress("owner")
	bot      = testutils.TestAddress("bot")
	shop     = testutils.TestAddress("shop")
	stranger = testutils.TestAddress("stranger")
	_        = chain.PackageAddress
	_        = bot
	_        = shop
	_        = stranger
)

// Contradictory rules are refused up front (Bursar JV-08).
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "t", 1000, 0, 0, 0, 0, "never", 0, 0)
	_ = id
	tamias.OpenJob(cross(cur), "t", 1000, 500, 400, 60, 0, "never", 0, 0)
}

// Error:
// tamias: BAD_PARAMS: per-payment cap above window cap, so a full payment could never pass
