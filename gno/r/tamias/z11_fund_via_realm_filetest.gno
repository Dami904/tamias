// PKGPATH: gno.land/r/test/z11_fund_via_realm
package z11_fund_via_realm

import (
	"chain"
	"testing"

	"gno.land/p/nt/testutils/v0"
	tamias "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v4"
)

var owner = testutils.TestAddress("owner")

// Fund only accepts coins sent by a user transaction calling it directly.
// When another realm's code calls Fund, the coins the user sent went to that
// realm, not to Tamias, so crediting them would credit coins that never
// arrived (Bursar F-09).
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "t", 1000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetOriginSend(chain.Coins{{"ugnot", 500}})
	fundThrough(cross(cur), id)
}

// fundThrough is what another realm's code calling Fund looks like.
func fundThrough(cur realm, id uint64) {
	tamias.Fund(cross(cur), id)
}

// Error:
// invalid non-origin call
