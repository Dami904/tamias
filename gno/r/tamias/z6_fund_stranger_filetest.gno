// PKGPATH: gno.land/r/test/z6_fund_stranger
package z6_fund_stranger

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

// Only the owner can fund, so nobody can credit coins to another's job (Bursar F-01).
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "t", 1000, 0, 0, 0, 0, "never", 0, 0)
	_ = id
	testing.SetRealm(testing.NewUserRealm(stranger))
	testing.IssueCoins(chain.PackageAddress("gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v4"), chain.Coins{{"ugnot", 500}})
	testing.SetOriginSend(chain.Coins{{"ugnot", 500}})
	tamias.Fund(cross(cur), id)
}

// Error:
// tamias: only the job owner can do this
