package tamias

import (
	"strings"
	"testing"

	"gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2"
)

// withHistory lowers the history limits for one test and returns the undo.
func withHistory(keep, max int) func() {
	k, m := keepFull, maxDecisions
	keepFull, maxDecisions = keep, max
	return func() { keepFull, maxDecisions = k, m }
}

// Old decisions shrink to a receipt, and an op still pays at most once:
// replaying a compacted op, even with other terms, returns its stored result
// and moves nothing, and a seller can still read its receipt.
func TestCompactionKeepsReceipts(cur realm, t *testing.T) {
	defer withHistory(3, 1_000)()
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "compact", 10_000, 500, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	AddPayee(cross(cur), id, shop2, "", "")

	testing.SetRealm(testing.NewUserRealm(bot))
	pay := func(op string, to address, amount int64, state, reason string) {
		s, r := Pay(cross(cur), id, op, to, amount, "memo "+op)
		expect(t, op, s, r, state, reason)
	}
	pay("c1", shop, 100, Paid, "")
	pay("c2", shop, 900, Denied, policy.PerTxCapExceeded)
	for _, op := range []string{"c3", "c4", "c5", "c6"} {
		pay(op, shop, 100, Paid, "")
	}
	j := getJob(id)
	if j.Payments.Size() != 3 || j.Compacted != 3 || j.Seq != 6 {
		t.Fatalf("full %d, compacted %d, seq %d", j.Payments.Size(), j.Compacted, j.Seq)
	}
	if j.payment(bot, "c1") != nil {
		t.Fatal("c1 should be compacted")
	}

	shopBefore, shop2Before := balance(shop), balance(shop2)
	pay("c1", shop2, 400, Paid, "")                       // other terms: still the stored result
	pay("c2", shop, 900, Denied, policy.PerTxCapExceeded) // a compacted refusal replays too
	if balance(shop) != shopBefore || balance(shop2) != shop2Before || j.Seq != 6 {
		t.Fatal("a replay of a compacted op moved coins or stored a decision")
	}
	if st, to, amt := Receipt(id, bot, "c1"); st != Paid || to != shop || amt != 100 {
		t.Fatalf("compacted receipt: %s %s %d", st, to, amt)
	}
	if !strings.Contains(Render("job/"+idStr(id)+"/pay/1"), "compacted") {
		t.Fatal("a compacted decision's page must say so")
	}
	if !strings.Contains(Render("job/"+idStr(id)), "3 older decisions compacted") {
		t.Fatal("job page must count compacted decisions")
	}
	solvent(t, id)
}

// A held payment is never compacted while it waits; once decided it can be,
// and its receipt still answers replays.
func TestCompactionNeverTouchesHeld(cur realm, t *testing.T) {
	defer withHistory(2, 1_000)()
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "held", 10_000, 0, 0, 0, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")

	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "held", shop, 600, "")
	expect(t, "held", s, r, Pending, "")
	for _, op := range []string{"p1", "p2", "p3", "p4"} {
		s, r = Pay(cross(cur), id, op, shop, 100, "")
		expect(t, op, s, r, Paid, "")
	}
	j := getJob(id)
	if j.payment(bot, "held") == nil || j.Compacted != 3 {
		t.Fatalf("held must stay full; compacted %d", j.Compacted)
	}
	shopBefore := balance(shop)
	testing.SetRealm(testing.NewUserRealm(owner))
	s, r = Approve(cross(cur), id, bot, "held")
	expect(t, "approve", s, r, Paid, "")
	if balance(shop) != shopBefore+600 {
		t.Fatal("approval did not pay once")
	}

	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "p5", shop, 100, "") // now "held" is the oldest decided
	expect(t, "p5", s, r, Paid, "")
	if j.payment(bot, "held") != nil {
		t.Fatal("decided hold should be compacted")
	}
	shopBefore = balance(shop)
	s, r = Pay(cross(cur), id, "held", shop, 600, "")
	expect(t, "replay held", s, r, Paid, "")
	if st, _, amt := Receipt(id, bot, "held"); st != Paid || amt != 600 || balance(shop) != shopBefore {
		t.Fatal("compacted approval receipt or replay is wrong")
	}
	solvent(t, id)
}

// At the history cap a job takes no new payments and stores nothing more,
// but replays, approvals and Close (the owner's refund) still work.
func TestHistoryFull(cur realm, t *testing.T) {
	defer withHistory(100, 4)()
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "full", 10_000, 0, 0, 0, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")

	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "h", shop, 600, "")
	expect(t, "h", s, r, Pending, "")
	for _, op := range []string{"a", "b", "c"} {
		s, r = Pay(cross(cur), id, op, shop, 100, "")
		expect(t, op, s, r, Paid, "")
	}
	shopBefore := balance(shop)
	s, r = Pay(cross(cur), id, "d", shop, 100, "")
	expect(t, "full", s, r, Denied, HistoryFull)
	if getJob(id).Seq != 4 || balance(shop) != shopBefore {
		t.Fatal("a full job stored a decision or moved coins")
	}
	if st, _, _ := Receipt(id, bot, "d"); st != "" {
		t.Fatal("refusal at the cap must not be stored")
	}
	s, r = Pay(cross(cur), id, "a", shop, 100, "")
	expect(t, "replay at the cap", s, r, Paid, "")

	testing.SetRealm(testing.NewUserRealm(owner))
	s, r = Approve(cross(cur), id, bot, "h")
	expect(t, "approve at the cap", s, r, Paid, "")
	if !strings.Contains(Render("job/"+idStr(id)), HistoryFull) {
		t.Fatal("job page must say the history is full")
	}
	ownerBefore := balance(owner)
	Close(cross(cur), id)
	if balance(owner) != ownerBefore+10_000-900 {
		t.Fatalf("refund at the cap: got %d", balance(owner)-ownerBefore)
	}
	solvent(t, id)
}

// Once an agent is revoked its further attempts are refused as events only,
// so a revoked agent cannot fill a job's history up to the cap.
func TestRevokedRefusalsNotStored(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "revoked", 10_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	RevokeAgent(cross(cur), id, bot)
	seq, refusals := getJob(id).Seq, getJob(id).Refusals

	testing.SetRealm(testing.NewUserRealm(bot))
	for _, op := range []string{"r1", "r2", "r3"} {
		s, r := Pay(cross(cur), id, op, shop, 100, "")
		expect(t, op, s, r, Denied, policy.AgentRevoked)
	}
	if getJob(id).Seq != seq || getJob(id).Refusals != refusals {
		t.Fatal("a revoked agent's refusals were stored")
	}
	if st, _, _ := Receipt(id, bot, "r1"); st != "" {
		t.Fatal("revoked refusal has a receipt")
	}
	solvent(t, id)
}

// withRefusals lowers the stored-refusal budget per agent tree for one test.
func withRefusals(n int) func() {
	old := maxRefusals
	maxRefusals = n
	return func() { maxRefusals = old }
}

// Each owner-added agent and the helpers below it share a budget of stored
// refusals; beyond it their refusals are events only. One agent cannot fill a
// job's history with refusals and lock out the others.
func TestRefusalBudgetPerAgentTree(cur realm, t *testing.T) {
	defer withRefusals(3)()
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "budget", 10_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 5_000, true, "")
	AddAgent(cross(cur), id, judge, 5_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	j := getJob(id)

	testing.SetRealm(testing.NewUserRealm(bot))
	for _, op := range []string{"x1", "x2", "x3", "x4", "x5"} {
		s, r := Pay(cross(cur), id, op, shop2, 1, "") // shop2 is not a payee
		expect(t, op, s, r, Denied, policy.PayeeNotAllowed)
	}
	if j.Seq != 3 || j.Refusals != 3 {
		t.Fatalf("stored %d decisions, %d refusals; want 3", j.Seq, j.Refusals)
	}
	SpawnHelper(cross(cur), id, helper, 100, false, "")
	testing.SetRealm(testing.NewUserRealm(helper))
	s, r := Pay(cross(cur), id, "hx", shop2, 1, "")
	expect(t, "helper", s, r, Denied, policy.PayeeNotAllowed)
	if j.Seq != 3 {
		t.Fatal("a helper's refusal must count against its root agent's budget")
	}
	s, r = Pay(cross(cur), id, "hp", shop, 10, "")
	expect(t, "helper still pays", s, r, Paid, "")

	testing.SetRealm(testing.NewUserRealm(judge))
	s, r = Pay(cross(cur), id, "jx", shop2, 1, "")
	expect(t, "other agent refused", s, r, Denied, policy.PayeeNotAllowed)
	s, r = Pay(cross(cur), id, "jp", shop, 10, "")
	expect(t, "other agent pays", s, r, Paid, "")
	if j.Seq != 6 {
		t.Fatalf("other agent's decisions must be stored: seq %d", j.Seq)
	}
	solvent(t, id)
}

// At the cap, a refusal keeps its real reason (as an event only); only a
// payment that would otherwise go through gets HISTORY_FULL.
func TestCapKeepsRealReasons(cur realm, t *testing.T) {
	defer withHistory(100, 2)()
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "reasons", 10_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 5_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	Pay(cross(cur), id, "a", shop, 10, "")
	Pay(cross(cur), id, "b", shop, 10, "")

	testing.SetRealm(testing.NewUserRealm(stranger))
	s, r := Pay(cross(cur), id, "s", shop, 10, "")
	expect(t, "stranger at the cap", s, r, Denied, policy.AgentNotInJob)
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r = Pay(cross(cur), id, "c", shop2, 10, "")
	expect(t, "refusal at the cap", s, r, Denied, policy.PayeeNotAllowed)
	s, r = Pay(cross(cur), id, "d", shop, 10, "")
	expect(t, "payment at the cap", s, r, Denied, HistoryFull)
	if getJob(id).Seq != 2 {
		t.Fatal("nothing may be stored at the cap")
	}
	solvent(t, id)
}

// Compaction leaves held payments whole, so Close still rejects them and
// refunds exactly; a compacted op can no longer be approved.
func TestCloseWithHeldAfterCompaction(cur realm, t *testing.T) {
	defer withHistory(2, 1_000)()
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "close", 10_000, 0, 0, 0, 0, "above", 500, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "held", shop, 600, "")
	expect(t, "held", s, r, Pending, "")
	for _, op := range []string{"p1", "p2", "p3", "p4"} {
		Pay(cross(cur), id, op, shop, 100, "")
	}
	testing.SetRealm(testing.NewUserRealm(owner))
	if !panics(func() { Approve(cross(cur), id, bot, "p1") }) {
		t.Fatal("a compacted op must not be approvable")
	}
	ownerBefore := balance(owner)
	Close(cross(cur), id)
	if got := balance(owner) - ownerBefore; got != 10_000-400 {
		t.Fatalf("refund after compaction: %d", got)
	}
	if st, _, _ := Receipt(id, bot, "held"); st != Rejected {
		t.Fatalf("held payment after close: %s", st)
	}
	solvent(t, id)
}
