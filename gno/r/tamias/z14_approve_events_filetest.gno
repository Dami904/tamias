// PKGPATH: gno.land/r/test/z14_approve_events
package z14_approve_events

import (
	"chain"
	"testing"

	"gno.land/p/nt/testutils/v0"
	tamias "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
)

var (
	owner = testutils.TestAddress("owner")
	bot   = testutils.TestAddress("bot")
	shop  = testutils.TestAddress("shop")
)

// Held, approved, then a second hold closed out with the job: the
// approval-path events and storage, pinned.
func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := tamias.OpenJob(cross(cur), "approvals", 10_000, 0, 0, 0, 0, "above", 500, 0)
	testing.IssueCoins(chain.PackageAddress("gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"), chain.Coins{{"ugnot", 5_000}})
	testing.SetOriginSend(chain.Coins{{"ugnot", 5_000}})
	tamias.Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	tamias.AddAgent(cross(cur), id, bot, 4_000, false, "bot")
	tamias.AddPayee(cross(cur), id, shop, "", "shop")

	testing.SetRealm(testing.NewUserRealm(bot))
	println(tamias.Pay(cross(cur), id, "big", shop, 800, ""))
	testing.SetRealm(testing.NewUserRealm(owner))
	println(tamias.Approve(cross(cur), id, bot, "big"))
	testing.SetRealm(testing.NewUserRealm(bot))
	println(tamias.Pay(cross(cur), id, "big2", shop, 900, ""))
	testing.SetRealm(testing.NewUserRealm(owner))
	tamias.Close(cross(cur), id)
	println(tamias.Receipt(id, bot, "big2"))
	println(tamias.Totals(id))
}

// Output:
// PENDING_APPROVAL
// PAID
// PENDING_APPROVAL
// REJECTED g1wd5x7uzlta047h6lta047h6lta047h6lw8qs6c 900
// 5000 800 0 4200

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
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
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
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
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
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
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
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
//   },
//   {
//     "type": "Held",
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
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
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
//         "value": "800"
//       },
//       {
//         "key": "approver",
//         "value": "g1damkuetjta047h6lta047h6lta047h6lwwxf76"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
//   },
//   {
//     "type": "Held",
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
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
//   },
//   {
//     "type": "Released",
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
//         "key": "state",
//         "value": "REJECTED"
//       },
//       {
//         "key": "reason",
//         "value": "JOB_CLOSED"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
//   },
//   {
//     "type": "Closed",
//     "attrs": [
//       {
//         "key": "job",
//         "value": "1"
//       },
//       {
//         "key": "refund",
//         "value": "4200"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"
//   }
// ]

// Storage:
// gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5: 21791
// gno.land/r/test/z14_approve_events: 0
