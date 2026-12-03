// PKGPATH: gno.land/r/test/z1_owner_only
package z1_owner_only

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

// A stranger cannot change a job's rules.
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "t", 1000, 0, 0, 0, 0, "never", 0, 0)
	_ = id
	testing.SetRealm(testing.NewUserRealm(stranger))
	tamias.AddAgent(cross(cur), id, stranger, 1000, true, "")
}

// Error:
// tamias: only the job owner can do this
