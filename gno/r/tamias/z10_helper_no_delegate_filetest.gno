// PKGPATH: gno.land/r/test/z10_helper_no_delegate
package z10_helper_no_delegate

import (
	"chain"
	"testing"

	"gno.land/p/nt/testutils/v0"
	tamias "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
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

// An agent without canDelegate cannot spawn helpers.
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "t", 1000, 0, 0, 0, 0, "never", 0, 0)
	_ = id
	tamias.AddAgent(cross(cur), id, bot, 500, false, "")
	testing.SetRealm(testing.NewUserRealm(bot))
	tamias.SpawnHelper(cross(cur), id, stranger, 1, false, "")
}

// Error:
// tamias: this agent may not delegate
