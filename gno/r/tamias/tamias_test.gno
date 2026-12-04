package tamias

import (
	"chain"
	"chain/banker"
	"strconv"
	"strings"
	"testing"
	"time"

	"gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2"
	"gno.land/p/nt/testutils/v0"
)

const pkgPath = "gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5"

var (
	self     = chain.PackageAddress(pkgPath)
	owner    = testutils.TestAddress("owner")
	bot      = testutils.TestAddress("bot")
	helper   = testutils.TestAddress("helper")
	shop     = testutils.TestAddress("shop")
	shop2    = testutils.TestAddress("shop2")
	stranger = testutils.TestAddress("stranger")
	judge    = testutils.TestAddress("judge")
)

// prepareFund makes the next Fund call look like a MsgCall sending amount.
// The caller must already be set in the test itself: testing.SetRealm only
// applies to the frame that calls it.
func prepareFund(amount int64) {
	testing.IssueCoins(self, chain.Coins{{"ugnot", amount}})
	testing.SetOriginSend(chain.Coins{{"ugnot", amount}})
}

func balance(a address) int64 { return banker.NewReadonlyBanker().GetCoins(a).AmountOf("ugnot") }

// solvent is the invariant every test ends with: the realm holds at least
// what it owes, and every job's books add up.
//
// The gno test runner resets coin balances at the start of each test
// function but keeps realm state, so the balance is compared only with
// what jobs opened in this test (ids >= from) owe.
func solvent(t *testing.T, from uint64) {
	bal, _ := Solvency()
	var owed int64
	jobs.Iterate(pad(from), "", func(_ string, v any) bool {
		owed += v.(*Job).owed()
		return false
	})
	if bal < owed {
		t.Fatalf("INSOLVENT: balance %d < owed %d", bal, owed)
	}
	jobs.Iterate("", "", func(_ string, v any) bool {
		j := v.(*Job)
		if j.Spent+j.Reserved > j.Deposited || j.Spent < 0 || j.Reserved < 0 {
			t.Fatalf("job %d books: spent %d reserved %d deposited %d", j.ID, j.Spent, j.Reserved, j.Deposited)
		}
		j.Agents.Iterate("", "", func(_ string, a any) bool {
			ag := a.(*Agent)
			if ag.Lim.Used > ag.Lim.Max || ag.Lim.Used < 0 {
				t.Fatalf("agent %s used %d of %d", ag.Addr, ag.Lim.Used, ag.Lim.Max)
			}
			return false
		})
		return false
	})
}

func expect(t *testing.T, what, state, reason, wantState, wantReason string) {
	t.Helper()
	if state != wantState || reason != wantReason {
		t.Fatalf("%s: got %s/%s, want %s/%s", what, state, reason, wantState, wantReason)
	}
}

func TestPayAndRefusals(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "research run", 10_000, 3_000, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(8_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 5_000, false, "bot")
	AddPayee(cross(cur), id, shop, "data", "Tavern Shop")

	before := balance(shop)
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "op-1", shop, 1_000, "a joke")
	expect(t, "pay", s, r, Paid, "")
	if got := balance(shop) - before; got != 1_000 {
		t.Fatalf("shop received %d", got)
	}

	// Replay: same agent and op return the first result and pay nothing.
	s, r = Pay(cross(cur), id, "op-1", shop, 1_000, "a joke")
	expect(t, "replay", s, r, Paid, "")
	if got := balance(shop) - before; got != 1_000 {
		t.Fatalf("replay paid again: shop received %d", got)
	}

	// Receipt, as a seller would check it.
	st, to, amt := Receipt(id, bot, "op-1")
	if st != Paid || to != shop || amt != 1_000 {
		t.Fatalf("receipt %s %s %d", st, to, amt)
	}

	s, r = Pay(cross(cur), id, "op-2", shop2, 10, "")
	expect(t, "unknown payee", s, r, Denied, policy.PayeeNotAllowed)
	s, r = Pay(cross(cur), id, "op-3", self, 10, "")
	expect(t, "realm as payee", s, r, Denied, policy.PayeeNotAllowed)
	s, r = Pay(cross(cur), id, "op-4", shop, 3_001, "")
	expect(t, "per-payment cap", s, r, Denied, policy.PerTxCapExceeded)
	s, r = Pay(cross(cur), id, "op-5", shop, 0, "")
	expect(t, "zero", s, r, Denied, policy.InvalidAmount)
	s, r = Pay(cross(cur), id, "op-6", shop, -5, "")
	expect(t, "negative", s, r, Denied, policy.InvalidAmount)

	// Spend up to the agent limit, then one more.
	s, r = Pay(cross(cur), id, "op-7", shop, 3_000, "")
	expect(t, "op-7", s, r, Paid, "")
	s, r = Pay(cross(cur), id, "op-8", shop, 1_001, "")
	expect(t, "agent limit", s, r, Denied, policy.AgentLimitExceeded)

	// Bursar F-04: the refusal explains itself.
	p := getJob(id).payment(bot, "op-8")
	if p.Max != 5_000 || p.Left != 1_000 || p.Amount != 1_001 || p.Payee != shop {
		t.Fatalf("refusal record: %+v", p)
	}

	// A stranger is refused and recorded under its own op namespace, so it
	// cannot squat the bot's next op id.
	testing.SetRealm(testing.NewUserRealm(stranger))
	s, r = Pay(cross(cur), id, "op-9", shop, 1, "")
	expect(t, "stranger", s, r, Denied, policy.AgentNotInJob)
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "op-9", shop, 1, "")
	expect(t, "bot's own op-9", s, r, Paid, "")

	if Remaining(id, bot) != 999 {
		t.Fatalf("remaining %d", Remaining(id, bot))
	}
	// A stranger's refusal is an event only: no stored record.
	if st, _, _ := Receipt(id, stranger, "op-9"); st != "" {
		t.Fatalf("stranger refusal was stored: %s", st)
	}
	if getJob(id).Refusals != 6 {
		t.Fatalf("refusals %d", getJob(id).Refusals)
	}
	solvent(t, id)
}

func TestFundingAndBudget(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "small", 1_000, 0, 0, 0, 0, "never", 0, 0)
	AddAgent(cross(cur), id, bot, 1_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "a", shop, 1, "")
	expect(t, "nothing deposited", s, r, Denied, policy.JobUnderfunded)

	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(600)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "b", shop, 601, "")
	expect(t, "underfunded", s, r, Denied, policy.JobUnderfunded)
	s, r = Pay(cross(cur), id, "c", shop, 600, "")
	expect(t, "exact deposit", s, r, Paid, "")

	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(5_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	// A second agent with room of its own still cannot pass the job budget.
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, helper, 1_000, false, "")
	testing.SetRealm(testing.NewUserRealm(helper))
	s, r = Pay(cross(cur), id, "d", shop, 401, "")
	expect(t, "budget", s, r, Denied, policy.JobBudgetExceeded)
	s, r = Pay(cross(cur), id, "e", shop, 400, "")
	expect(t, "rest of budget", s, r, Paid, "")
	solvent(t, id)
}

// Coins sent to the realm outside Fund are never credited to a job
// (Bursar F-01).
func TestStrayCoinsNotCredited(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "stray", 1_000, 0, 0, 0, 0, "never", 0, 0)
	if realmAddr != self {
		t.Fatalf("realm address %s, want %s", realmAddr, self)
	}
	balBefore, owedBefore := Solvency()
	testing.IssueCoins(self, chain.Coins{{"ugnot", 777}})
	bal, owed := Solvency()
	if bal-balBefore != 777 || owed != owedBefore {
		t.Fatalf("stray coins changed what is owed: %d -> %d", owedBefore, owed)
	}
	if d, _, _, _ := Totals(id); d != 0 {
		t.Fatalf("stray coins credited: %d", d)
	}
	solvent(t, id)
}

func TestCategoryBudget(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "cats", 10_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "images", "")
	AddPayee(cross(cur), id, shop2, "reports", "")
	SetCategory(cross(cur), id, "images", 500)
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "a", shop, 400, "")
	expect(t, "in category", s, r, Paid, "")
	s, r = Pay(cross(cur), id, "b", shop, 101, "")
	expect(t, "over category", s, r, Denied, policy.CategoryBudgetExceeded)
	s, r = Pay(cross(cur), id, "c", shop2, 2_000, "")
	expect(t, "other category", s, r, Paid, "")
	solvent(t, id)
}

func TestRateWindow(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "rate", 100_000, 2_000, 2_000, 60, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "a", shop, 1_500, "")
	expect(t, "first", s, r, Paid, "")
	testing.SkipHeights(11) // 55 s later: still inside the window
	s, r = Pay(cross(cur), id, "b", shop, 600, "")
	expect(t, "burst", s, r, Denied, policy.RateLimited)
	testing.SkipHeights(1) // 60 s after the first payment: it has aged out
	s, r = Pay(cross(cur), id, "c", shop, 2_000, "")
	expect(t, "after window", s, r, Paid, "")
	solvent(t, id)
}

func TestApprovals(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "approvals", 100_000, 0, 0, 0, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	AddApprover(cross(cur), id, judge)

	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "small", shop, 500, "")
	expect(t, "at threshold", s, r, Paid, "")

	before := balance(shop)
	s, r = Pay(cross(cur), id, "big", shop, 800, "")
	expect(t, "held", s, r, Pending, "")
	if balance(shop) != before {
		t.Fatal("held payment moved coins")
	}
	if _, _, res, _ := Totals(id); res != 800 {
		t.Fatalf("reserved %d", res)
	}
	if Remaining(id, bot) != 10_000-500-800 {
		t.Fatalf("reservation not counted: %d", Remaining(id, bot))
	}
	testing.SetRealm(testing.NewUserRealm(judge))
	s, r = Approve(cross(cur), id, bot, "big")
	expect(t, "approve", s, r, Paid, "")
	if balance(shop)-before != 800 {
		t.Fatal("approval did not pay")
	}

	// Reject gives the room back.
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "big2", shop, 900, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	Reject(cross(cur), id, bot, "big2")
	if Remaining(id, bot) != 10_000-500-800 {
		t.Fatalf("reject did not release: %d", Remaining(id, bot))
	}
	if st, _, _ := Receipt(id, bot, "big2"); st != Rejected {
		t.Fatalf("state %s", st)
	}

	// A rule change voids older pending approvals.
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "big3", shop, 900, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	SetParams(cross(cur), id, 100_000, 0, 0, 0, 0, "above", 500)
	s, r = Approve(cross(cur), id, bot, "big3")
	expect(t, "stale", s, r, Rejected, StalePolicy)

	// Revoking the agent blocks approval of what it asked for.
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "big4", shop, 900, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	RevokeAgent(cross(cur), id, bot)
	s, r = Approve(cross(cur), id, bot, "big4")
	expect(t, "revoked", s, r, Rejected, policy.AgentRevoked)
	if _, _, res, _ := Totals(id); res != 0 {
		t.Fatalf("reservations left: %d", res)
	}
	solvent(t, id)
}

func TestApprovalExpiry(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "expiry", 10_000, 0, 1_000, 3_600, 0, "always", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "x", shop, 1_000, "")
	expect(t, "held", s, r, Pending, "")
	s, r = Pay(cross(cur), id, "y", shop, 1, "")
	expect(t, "window holds the reservation", s, r, Denied, policy.RateLimited)

	testing.SkipHeights(defaultApprovalSecs/5 + 1)
	testing.SetRealm(testing.NewUserRealm(stranger)) // anyone may expire it
	Expire(cross(cur), id, bot, "x")
	if st, _, _ := Receipt(id, bot, "x"); st != Expired {
		t.Fatalf("state %s", st)
	}
	if Remaining(id, bot) != 10_000 {
		t.Fatalf("expiry did not release: %d", Remaining(id, bot))
	}
	solvent(t, id)
}

// A realm, such as a DAO or multisig, can approve.
func TestRealmApprover(cur realm, t *testing.T) {
	const daoPath = "gno.land/r/demo/somedao"
	dao := chain.PackageAddress(daoPath)
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "dao", 10_000, 0, 0, 0, 0, "always", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	AddApprover(cross(cur), id, dao)
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "p", shop, 2_000, "")
	testing.SetRealm(testing.NewCodeRealm(daoPath))
	s, r := Approve(cross(cur), id, bot, "p")
	expect(t, "dao approve", s, r, Paid, "")
	if p := getJob(id).payment(bot, "p"); p.DecidedBy != dao {
		t.Fatalf("decided by %s", p.DecidedBy)
	}
	solvent(t, id)
}

func TestDelegation(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "tree", 10_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 1_000, true, "lead")
	AddPayee(cross(cur), id, shop, "", "")

	testing.SetRealm(testing.NewUserRealm(bot))
	SpawnHelper(cross(cur), id, helper, 600, false, "sub")
	if Remaining(id, bot) != 400 {
		t.Fatalf("carve: lead has %d", Remaining(id, bot))
	}
	s, r := Pay(cross(cur), id, "lead-1", shop, 401, "")
	expect(t, "lead over its share", s, r, Denied, policy.AgentLimitExceeded)

	testing.SetRealm(testing.NewUserRealm(helper))
	s, r = Pay(cross(cur), id, "h-1", shop, 600, "")
	expect(t, "helper", s, r, Paid, "")
	s, r = Pay(cross(cur), id, "h-2", shop, 1, "")
	expect(t, "helper limit", s, r, Denied, policy.AgentLimitExceeded)

	// Revoking the parent stops the helper too.
	testing.SetRealm(testing.NewUserRealm(owner))
	SetAgentLimit(cross(cur), id, bot, 2_000)
	RevokeAgent(cross(cur), id, bot)
	testing.SetRealm(testing.NewUserRealm(helper))
	s, r = Pay(cross(cur), id, "h-3", shop, 1, "")
	expect(t, "parent revoked", s, r, Denied, policy.AgentRevoked)
	if Remaining(id, helper) != 0 {
		t.Fatal("revoked helper shows room")
	}
	solvent(t, id)
}

func TestPauseAndClose(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "close", 10_000, 0, 0, 0, 0, "above", 1_000, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "a", shop, 1_000, "")
	Pay(cross(cur), id, "held", shop, 3_000, "")

	testing.SetRealm(testing.NewUserRealm(owner))
	Pause(cross(cur), id)
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "b", shop, 1, "")
	expect(t, "paused", s, r, Denied, policy.JobNotActive)

	ownerBefore := balance(owner)
	testing.SetRealm(testing.NewUserRealm(owner))
	Close(cross(cur), id) // works while paused, rejects the held payment
	if got := balance(owner) - ownerBefore; got != 9_000 {
		t.Fatalf("refund %d, want 9000", got)
	}
	if st, _, _ := Receipt(id, bot, "held"); st != Rejected {
		t.Fatalf("held payment state %s", st)
	}
	dep, spent, res, ref := Totals(id)
	if dep != 10_000 || spent != 1_000 || res != 0 || ref != 9_000 {
		t.Fatalf("totals %d %d %d %d", dep, spent, res, ref)
	}
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "c", shop, 1, "")
	expect(t, "closed", s, r, Denied, policy.JobNotActive)
	solvent(t, id)
}

func TestJobExpiry(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	now := time.Now().Unix()
	id := OpenJob(cross(cur), "deadline", 10_000, 0, 0, 0, 0, "never", 0, now+50)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "a", shop, 1, "")
	expect(t, "before", s, r, Paid, "")
	testing.SkipHeights(10) // 50 s: exactly at the deadline
	s, r = Pay(cross(cur), id, "b", shop, 1, "")
	expect(t, "at deadline", s, r, Denied, policy.JobExpired)
	solvent(t, id)
}

func TestRender(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "*bold* [link](http://x) | pipe", 1_000, 0, 0, 0, 0, "never", 0, 0)
	home := Render("")
	if !strings.Contains(home, "# Tamias") || !strings.Contains(home, "Realm balance") {
		t.Fatalf("home:\n%s", home)
	}
	page := Render("job/" + idStr(id))
	if strings.Contains(page, "[link](http") || strings.Contains(page, "*bold*") {
		t.Fatalf("title not escaped:\n%s", page)
	}
	if !strings.Contains(Render("job/999999"), "Not found") || !strings.Contains(Render("../../x"), "Not found") {
		t.Fatal("bad paths must render Not found")
	}
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 1_000, false, "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "r1", shop, 5, "")
	one := Render("job/" + idStr(id) + "/pay/1")
	if !strings.Contains(one, policy.PayeeNotAllowed) {
		t.Fatalf("decision page:\n%s", one)
	}
}

// A decision page shows every check in order: those before the reason
// passed, the reason failed, later ones never ran. A paid page shows all 12
// passed. The agent page lists the agent's jobs and decisions, and the home
// page has totals.
func TestRenderChecksAgentAndTotals(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "checks", 10_000, 500, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 5_000, false, "*bot* [x](http://y)")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	expectPay := func(op string, amount int64, state, reason string) {
		s, r := Pay(cross(cur), id, op, shop, amount, "")
		expect(t, op, s, r, state, reason)
	}
	expectPay("big", 900, Denied, policy.PerTxCapExceeded)
	expectPay("ok", 100, Paid, "")
	base := "job/" + idStr(id) + "/pay/"

	denied := Render(base + "1")
	for _, want := range []string{
		"✅ passed | `" + policy.PayeeNotAllowed + "`",
		"❌ failed | `" + policy.PerTxCapExceeded + "`",
		"not checked | `" + policy.RateLimited + "`",
	} {
		if !strings.Contains(denied, want) {
			t.Fatalf("denied page lacks %q:\n%s", want, denied)
		}
	}
	paid := Render(base + "2")
	if strings.Count(paid, "✅ passed") != len(policy.Codes()) || strings.Contains(paid, "failed") {
		t.Fatalf("paid page must show every check passed:\n%s", paid)
	}

	ag := Render("agent/" + bot.String())
	for _, want := range []string{"(:job/" + idStr(id) + ")", "(:job/" + idStr(id) + "/pay/1)", policy.PerTxCapExceeded} {
		if !strings.Contains(ag, want) {
			t.Fatalf("agent page lacks %q:\n%s", want, ag)
		}
	}
	if strings.Contains(ag, "[x](http") || strings.Contains(ag, "*bot*") {
		t.Fatalf("agent label not escaped:\n%s", ag)
	}
	if !strings.Contains(Render("agent/"+stranger.String()), "not an agent of any job") {
		t.Fatal("unknown agent page")
	}
	if !strings.Contains(Render("agent/nope"), "Not found") {
		t.Fatal("invalid address must render Not found")
	}
	if !strings.Contains(Render("job/"+idStr(id)), "(:agent/"+bot.String()+")") {
		t.Fatal("job page must link agents to their page")
	}
	// Both decision lists end each row with the decision's block time, so a
	// reader can date a decision without opening it.
	at := " | " + strconv.FormatInt(time.Now().Unix(), 10) + " |\n"
	if !strings.Contains(Render("job/"+idStr(id)), "| When (unix) |") || !strings.Contains(Render("job/"+idStr(id)), at) {
		t.Fatalf("job page decisions lack their time:\n%s", Render("job/"+idStr(id)))
	}
	if !strings.Contains(ag, "| When (unix) |") || !strings.Contains(ag, at) {
		t.Fatalf("agent page decisions lack their time:\n%s", ag)
	}
	if home := Render(""); !strings.Contains(home, "decisions recorded") {
		t.Fatalf("home lacks totals:\n%s", home)
	}
	solvent(t, id)
}

// Held payments are capped, so Close always fits in one transaction and the
// owner's refund can never be locked by a flood of tiny held payments.
func TestPendingCapKeepsCloseBounded(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "flood", 100_000, 0, 0, 0, 0, "always", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	for i := 0; i < maxPending; i++ {
		s, r := Pay(cross(cur), id, "f-"+idStr(uint64(i)), shop, 1, "")
		expect(t, "flood", s, r, Pending, "")
	}
	s, r := Pay(cross(cur), id, "f-over", shop, 1, "")
	expect(t, "over the cap", s, r, Denied, TooManyPending)
	if Remaining(id, bot) != 100_000-maxPending {
		t.Fatalf("cap refusal must not reserve: %d", Remaining(id, bot))
	}
	ownerBefore := balance(owner)
	testing.SetRealm(testing.NewUserRealm(owner))
	Close(cross(cur), id)
	if got := balance(owner) - ownerBefore; got != 100_000 {
		t.Fatalf("refund %d", got)
	}
	if _, _, res, _ := Totals(id); res != 0 {
		t.Fatalf("reserved after close: %d", res)
	}
	solvent(t, id)
}

// Re-adding a payee with a new category voids older held payments to it.
func TestPayeeChangeVoidsHeld(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "payee change", 10_000, 0, 0, 0, 0, "always", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "a", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "h", shop, 100, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	RemovePayee(cross(cur), id, shop)
	AddPayee(cross(cur), id, shop, "b", "")
	s, r := Approve(cross(cur), id, bot, "h")
	expect(t, "revived payee", s, r, Rejected, StalePolicy)
	solvent(t, id)
}

// A late approval is counted in the window at the time coins leave, so
// approvals can never push more than WindowMax out within one window.
func TestLateApprovalRespectsWindow(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "late", 100_000, 0, 1_000, 60, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")

	// Approved inside its own window: the reservation becomes the spend,
	// not a second entry.
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "quick", shop, 600, "")
	expect(t, "quick held", s, r, Pending, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	s, r = Approve(cross(cur), id, bot, "quick")
	expect(t, "quick approve", s, r, Paid, "")
	if n := len(getJob(id).recent()); n != 1 {
		t.Fatalf("approval double-counted in the window: %d entries", n)
	}

	testing.SkipHeights(13) // 65 s: everything above aged out
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "held", shop, 600, "")
	expect(t, "held", s, r, Pending, "")
	testing.SkipHeights(13) // 65 s: the hold's own entry aged out
	s, r = Pay(cross(cur), id, "live1", shop, 400, "")
	expect(t, "live1", s, r, Paid, "")
	s, r = Pay(cross(cur), id, "live2", shop, 500, "")
	expect(t, "live2", s, r, Paid, "")

	// 900 left the realm in this window; 600 more would make 1500.
	before := balance(shop)
	testing.SetRealm(testing.NewUserRealm(owner))
	s, r = Approve(cross(cur), id, bot, "held")
	expect(t, "late approve", s, r, Pending, policy.RateLimited)
	if balance(shop) != before {
		t.Fatal("approval over the window moved coins")
	}
	if st, _, _ := Receipt(id, bot, "held"); st != Pending {
		t.Fatalf("state %s, want it still pending", st)
	}

	// Once the window has room, the same approval goes through and counts now.
	testing.SkipHeights(13)
	s, r = Approve(cross(cur), id, bot, "held")
	expect(t, "approve later", s, r, Paid, "")
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "after", shop, 500, "")
	expect(t, "approval counted at payout time", s, r, Denied, policy.RateLimited)
	solvent(t, id)
}

// Changing the window length clears it, and releasing an aged-out
// reservation never removes a different live spend.
func TestWindowChangesAndAgedRelease(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "window", 100_000, 0, 1_000, 60, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "held", shop, 600, "") // held, counts in the window
	testing.SkipHeights(13)                    // 65 s: its window entry aged out
	s, r := Pay(cross(cur), id, "live", shop, 400, "")
	expect(t, "live spend", s, r, Paid, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	Reject(cross(cur), id, bot, "held")
	if n := len(getJob(id).recent()); n != 1 {
		t.Fatalf("live spend lost from the window: %d entries", n)
	}
	SetParams(cross(cur), id, 100_000, 0, 1_000, 120, 0, "above", 500)
	if n := len(getJob(id).recent()); n != 0 {
		t.Fatalf("window not cleared on length change: %d", n)
	}
	solvent(t, id)
}

// A deferred approval changes nothing; a later Reject or Close then
// releases the reservation exactly once.
func TestDeferredApprovalThenRejectOrClose(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "deferred", 100_000, 0, 1_000, 60, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")

	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "h1", shop, 600, "")
	testing.SkipHeights(13)
	Pay(cross(cur), id, "l1", shop, 400, "")
	Pay(cross(cur), id, "l2", shop, 500, "")
	if n := len(getJob(id).recent()); n != 2 {
		t.Fatalf("setup: %d window entries", n)
	}

	testing.SetRealm(testing.NewUserRealm(owner))
	s, r := Approve(cross(cur), id, bot, "h1")
	expect(t, "deferred", s, r, Pending, policy.RateLimited)
	j := getJob(id)
	if len(j.recent()) != 2 || j.Reserved != 600 || Remaining(id, bot) != 100_000-600-400-500 {
		t.Fatalf("deferral changed state: %d entries, reserved %d, remaining %d",
			len(j.recent()), j.Reserved, Remaining(id, bot))
	}

	Reject(cross(cur), id, bot, "h1")
	if len(j.recent()) != 2 || j.Reserved != 0 || Remaining(id, bot) != 100_000-400-500 {
		t.Fatalf("reject after deferral: %d entries, remaining %d", len(j.recent()), Remaining(id, bot))
	}
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "fill", shop, 100, "")
	expect(t, "room left", s, r, Paid, "")
	s, r = Pay(cross(cur), id, "over", shop, 1, "")
	expect(t, "window full", s, r, Denied, policy.RateLimited)

	// Close after a deferral rejects the held payment and refunds the rest.
	testing.SkipHeights(13)
	Pay(cross(cur), id, "h2", shop, 600, "")
	testing.SkipHeights(13)
	Pay(cross(cur), id, "l3", shop, 500, "")
	Pay(cross(cur), id, "l4", shop, 500, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	s, r = Approve(cross(cur), id, bot, "h2")
	expect(t, "h2 deferred", s, r, Pending, policy.RateLimited)
	Close(cross(cur), id)
	if j.Reserved != 0 {
		t.Fatalf("close left %d reserved", j.Reserved)
	}
	if st, _, _ := Receipt(id, bot, "h2"); st != Rejected {
		t.Fatalf("h2 %s", st)
	}
	solvent(t, id)
}

// The count limit applies to a late approval too.
func TestLateApprovalCountLimit(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "count", 100_000, 0, 0, 60, 2, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "held", shop, 600, "")
	testing.SkipHeights(13)
	Pay(cross(cur), id, "a", shop, 100, "")
	Pay(cross(cur), id, "b", shop, 100, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	s, r := Approve(cross(cur), id, bot, "held")
	expect(t, "count", s, r, Pending, policy.RateLimited)
	solvent(t, id)
}

// Two holds with the same time and amount each move to approval time.
func TestTwinHoldsApproved(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "twins", 100_000, 0, 2_000, 60, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "x", shop, 600, "")
	Pay(cross(cur), id, "y", shop, 600, "")
	testing.SkipHeights(2)
	now := time.Now().Unix()
	testing.SetRealm(testing.NewUserRealm(owner))
	s, r := Approve(cross(cur), id, bot, "x")
	expect(t, "x", s, r, Paid, "")
	s, r = Approve(cross(cur), id, bot, "y")
	expect(t, "y", s, r, Paid, "")
	rec := getJob(id).recent()
	if len(rec) != 2 || rec[0].At != now || rec[1].At != now {
		t.Fatalf("window entries %v, want two at %d", rec, now)
	}
	solvent(t, id)
}

// A rule change voids a held payment before the window is looked at.
func TestStaleBeforeWindow(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "stale", 100_000, 0, 1_000, 60, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "h", shop, 600, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	SetParams(cross(cur), id, 100_000, 0, 1_000, 60, 0, "above", 400)
	s, r := Approve(cross(cur), id, bot, "h")
	expect(t, "stale", s, r, Rejected, StalePolicy)
	if n := len(getJob(id).recent()); n != 0 {
		t.Fatalf("stale hold left %d window entries", n)
	}
	solvent(t, id)
}

// After a window reset, releasing an older hold must not remove a new
// spend that happens to share its time and amount.
func TestResetWindowKeepsLookAlike(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "reset", 100_000, 0, 1_000, 60, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "old", shop, 600, "") // held, then the window is reset
	testing.SetRealm(testing.NewUserRealm(owner))
	SetParams(cross(cur), id, 100_000, 0, 1_000, 120, 0, "above", 700)
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "new", shop, 600, "") // same time, same amount
	expect(t, "new", s, r, Paid, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	Reject(cross(cur), id, bot, "old")
	if n := len(getJob(id).recent()); n != 1 {
		t.Fatalf("reject removed a live spend: %d entries", n)
	}
	solvent(t, id)
}

// A hold made in the same second as a window reset, but after it, has a live
// entry; releasing it must give the room back (block time has one-second
// resolution, so this is told apart by sequence, not by time).
func TestHoldAfterResetSameSecond(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "reset2", 100_000, 0, 1_000, 60, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(100_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 100_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	SetParams(cross(cur), id, 100_000, 0, 1_000, 120, 0, "above", 500) // reset now
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "h", shop, 600, "") // same second, after the reset
	expect(t, "held", s, r, Pending, "")
	testing.SetRealm(testing.NewUserRealm(owner))
	Reject(cross(cur), id, bot, "h")
	if n := len(getJob(id).recent()); n != 0 {
		t.Fatalf("rejected hold still counted in the window: %d entries", n)
	}
	solvent(t, id)
}

// The home page shows totals only: no job's title, owner or link, so a
// visitor cannot browse other people's work. An owner finds their own jobs
// on owner/<address>, which lists only that owner's jobs.
func TestPrivateHome(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	mine := OpenJob(cross(cur), "secret plan A", 1_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(judge))
	theirs := OpenJob(cross(cur), "other plan", 1_000, 0, 0, 0, 0, "never", 0, 0)
	home := Render("")
	if strings.Contains(home, "secret plan A") || strings.Contains(home, "other plan") ||
		strings.Contains(home, "(:job/") || strings.Contains(home, owner.String()[:8]) {
		t.Fatalf("home must not list jobs:\n%s", home)
	}
	if !strings.Contains(home, "decisions recorded") {
		t.Fatalf("home lacks totals:\n%s", home)
	}
	page := Render("owner/" + owner.String())
	if !strings.Contains(page, "secret plan A") || !strings.Contains(page, "(:job/"+idStr(mine)+")") {
		t.Fatalf("owner page lacks the owner's job:\n%s", page)
	}
	if strings.Contains(page, "other plan") || strings.Contains(page, "(:job/"+idStr(theirs)+")") {
		t.Fatalf("owner page shows another owner's job:\n%s", page)
	}
	if !strings.Contains(Render("owner/"+stranger.String()), "No jobs") {
		t.Fatal("an owner with no jobs must say so")
	}
	if !strings.Contains(Render("owner/g1nope"), "Not found") {
		t.Fatal("invalid owner address must render Not found")
	}
}
