// PKGPATH: gno.land/r/test/z5_carve
package z5_carve

import (
	"chain"
	"testing"

	"gno.land/p/nt/testutils/v0"
	tamias "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2"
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

// A helper cannot get more than its parent has left (strict carving).
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "t", 1000, 0, 0, 0, 0, "never", 0, 0)
	_ = id
	tamias.AddAgent(cross(cur), id, bot, 500, true, "")
	testing.SetRealm(testing.NewUserRealm(bot))
	tamias.SpawnHelper(cross(cur), id, stranger, 300, false, "")
	tamias.SpawnHelper(cross(cur), id, shop, 201, false, "")
}

// Error:
// tamias: CARVE_EXCEEDS_PARENT
