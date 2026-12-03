// PKGPATH: gno.land/r/test/z13_pay_events
package z13_pay_events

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
)

// The main pay path, pinned: every event a seller or indexer relies on, the
// and the storage it adds. (Gas is not pinned: it
// varies by a few hundred units between runs of the test VM; measured gas
// on Onyx is in docs/API_NOTES.md.)
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "events", 10_000, 3_000, 0, 0, 0, "never", 0, 0)
	testing.IssueCoins(chain.PackageAddress("gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"), chain.Coins{{"ugnot", 5_000}})
	testing.SetOriginSend(chain.Coins{{"ugnot", 5_000}})
	tamias.Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	tamias.AddAgent(cross(cur), id, bot, 4_000, false, "bot")
	tamias.AddPayee(cross(cur), id, shop, "", "shop")

	testing.SetRealm(testing.NewUserRealm(bot))
	println(tamias.Pay(cross(cur), id, "a", shop, 1_000, "paid"))
	println(tamias.Pay(cross(cur), id, "a", shop, 1_000, "paid"))
	println(tamias.Pay(cross(cur), id, "b", shop, 3_001, "too big"))
	testing.SetRealm(testing.NewUserRealm(stranger))
	println(tamias.Pay(cross(cur), id, "c", shop, 1, ""))
}

// Output:
// PAID
// PAID
// DENIED PER_TX_CAP_EXCEEDED
// DENIED AGENT_NOT_IN_JOB

// Events:
// [
//   {
//     "type": "JobOpened",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "owner",
//         "value": "g1damkuetjta047h6lta047h6lta047h6lwwxf76"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
//   },
//   {
//     "type": "Funded",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "amount",
//         "value": "5000"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
//   },
//   {
//     "type": "AgentAdded",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "agent",
//         "value": "g1vfhhgh6lta047h6lta047h6lta047h6lchem2e"
//       },
//       {
//         "key": "limit",
//         "value": "4000"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
//   },
//   {
//     "type": "PayeeAdded",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "payee",
//         "value": "g1wd5x7uzlta047h6lta047h6lta047h6lw8qs6c"
//       },
//       {
//         "key": "category",
//         "value": ""
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
//   },
//   {
//     "type": "Paid",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "seq",
//         "value": "1"
//       },
//       {
//         "key": "agent",
//         "value": "g1vfhhgh6lta047h6lta047h6lta047h6lchem2e"
//       },
//       {
//         "key": "payee",
//         "value": "g1wd5x7uzlta047h6lta047h6lta047h6lw8qs6c"
//       },
//       {
//         "key": "amount",
//         "value": "1000"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
//   },
//   {
//     "type": "Refused",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "seq",
//         "value": "2"
//       },
//       {
//         "key": "agent",
//         "value": "g1vfhhgh6lta047h6lta047h6lta047h6lchem2e"
//       },
//       {
//         "key": "reason",
//         "value": "PER_TX_CAP_EXCEEDED"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
//   },
//   {
//     "type": "Refused",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "agent",
//         "value": "g1wd68yctwvajhyh6lta047h6lta047h6lehrd0s"
//       },
//       {
//         "key": "reason",
//         "value": "AGENT_NOT_IN_JOB"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3"
//   }
// ]

// Storage:
// gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v3: 20260
// gno.land/r/test/z13_pay_events: 0
