// PKGPATH: gno.land/r/test/z12_fund_overflow
package z12_fund_overflow

import (
	"chain"
	"math"
	"testing"

	"gno.land/p/nt/testutils/v0"
	tamias "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2"
)

var owner = testutils.TestAddress("owner")

// A deposit that would overflow the job's total is refused, not wrapped.
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "big", 1000, 0, 0, 0, 0, "never", 0, 0)
	realmAddr := chain.PackageAddress("gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v2")
	testing.IssueCoins(realmAddr, chain.Coins{{"ugnot", math.MaxInt64}})
	testing.SetOriginSend(chain.Coins{{"ugnot", math.MaxInt64}})
	tamias.Fund(cross(cur), id)
	testing.SetOriginSend(chain.Coins{{"ugnot", 1}})
	tamias.Fund(cross(cur), id)
}

// Error:
// tamias: amount overflow
