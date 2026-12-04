// PKGPATH: gno.land/r/test/z9_bad_op
package z9_bad_op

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

// Op ids are restricted, so pages and keys stay clean.
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "t", 1000, 0, 0, 0, 0, "never", 0, 0)
	_ = id
	tamias.Pay(cross(cur), id, "a/b", shop, 1, "")
}

// Error:
// tamias: op may only use letters, digits and . _ : -
