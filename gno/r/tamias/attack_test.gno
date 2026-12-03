package tamias

import (
	"chain"
	"math"
	"strings"
	"testing"

	"gno.land/p/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/policy/v2"
	"gno.land/p/nt/testutils/v0"
)

// Replaying an op with a different payee or amount returns the first
// result and moves nothing: an op can never be re-pointed after the fact.
func TestReplayWithDifferentTerms(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "replay", 10_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, 10_000, false, "")
	AddPayee(cross(cur), id, shop, "", "")
	AddPayee(cross(cur), id, shop2, "", "")

	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "x", shop, 100, "")
	expect(t, "first", s, r, Paid, "")
	shopBefore, shop2Before := balance(shop), balance(shop2)
	s, r = Pay(cross(cur), id, "x", shop2, 9_000, "bigger, elsewhere")
	expect(t, "replay with new terms", s, r, Paid, "")
	if balance(shop) != shopBefore || balance(shop2) != shop2Before {
		t.Fatal("replay moved coins")
	}
	st, to, amt := Receipt(id, bot, "x")
	if st != Paid || to != shop || amt != 100 {
		t.Fatalf("receipt changed: %s %s %d", st, to, amt)
	}

	// A refused op stays refused, even when the retry would now pass.
	s, r = Pay(cross(cur), id, "y", shop, 20_000, "")
	expect(t, "refused", s, r, Denied, policy.AgentLimitExceeded)
	s, r = Pay(cross(cur), id, "y", shop, 1, "")
	expect(t, "refused op retried small", s, r, Denied, policy.AgentLimitExceeded)
	if Remaining(id, bot) != 10_000-100 {
		t.Fatalf("remaining %d", Remaining(id, bot))
	}
	solvent(t, id)
}

// Extreme amounts are refused by the rules, never by an overflow.
func TestHugeAmounts(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "huge", math.MaxInt64, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(1_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	AddAgent(cross(cur), id, bot, math.MaxInt64, false, "")
	AddPayee(cross(cur), id, shop, "", "")

	testing.SetRealm(testing.NewUserRealm(bot))
	s, r := Pay(cross(cur), id, "a", shop, 600, "")
	expect(t, "normal", s, r, Paid, "")
	// The agent limit is checked before the deposit; each refusal comes from
	// the first rule that fails, computed without overflow.
	cases := []struct {
		amt  int64
		want string
	}{
		{math.MaxInt64, policy.AgentLimitExceeded},
		{math.MaxInt64 - 599, policy.AgentLimitExceeded},
		{math.MaxInt64 - 600, policy.JobUnderfunded},
		{401, policy.JobUnderfunded},
	}
	for _, c := range cases {
		s, r = Pay(cross(cur), id, "max-"+idStr(uint64(c.amt)), shop, c.amt, "")
		expect(t, "huge "+idStr(uint64(c.amt)), s, r, Denied, c.want)
	}
	s, r = Pay(cross(cur), id, "min", shop, math.MinInt64, "")
	expect(t, "min int", s, r, Denied, policy.InvalidAmount)
	if _, spent, res, _ := Totals(id); spent != 600 || res != 0 {
		t.Fatalf("spent %d reserved %d", spent, res)
	}

	// An agent limit above the budget is refused when set.
	testing.SetRealm(testing.NewUserRealm(owner))
	id2 := OpenJob(cross(cur), "small", 1_000, 0, 0, 0, 0, "never", 0, 0)
	if !panics(func() { AddAgent(cross(cur), id2, bot, 1_001, false, "") }) {
		t.Fatal("agent limit above the budget was accepted")
	}
	solvent(t, id)
}

// Labels, titles and memos cannot break pages: control characters are
// refused when written, and markdown is escaped when shown.
func TestTextInjection(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "text", 10_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(10_000)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(owner))
	for _, bad := range []string{"line\nbreak", "tab\there", "nul\x00", "del\x7f", strings.Repeat("x", maxText+1)} {
		if !panics(func() { AddAgent(cross(cur), id, bot, 100, false, bad) }) {
			t.Fatalf("label %q accepted", bad)
		}
	}
	AddAgent(cross(cur), id, bot, 100, false, "| [x](javascript:alert(1)) |")
	AddPayee(cross(cur), id, shop, "", "<b>**shop**</b>")

	testing.SetRealm(testing.NewUserRealm(bot))
	if !panics(func() { Pay(cross(cur), id, "m", shop, 1, "two\nlines") }) {
		t.Fatal("memo with a newline accepted")
	}
	if !panics(func() { Pay(cross(cur), id, "m", shop, 1, strings.Repeat("m", maxMemo+1)) }) {
		t.Fatal("over-long memo accepted")
	}
	s, r := Pay(cross(cur), id, "m", shop, 1, "# heading [click](http://evil) `code`")
	expect(t, "memo", s, r, Paid, "")

	jobPage, payPage := Render("job/"+idStr(id)), Render("job/"+idStr(id)+"/pay/1")
	if !strings.Contains(jobPage, `\[x\]\(javascript`) || !strings.Contains(payPage, `\[click\]\(http`) {
		t.Fatalf("escaped label or memo missing:\n%s\n%s", jobPage, payPage)
	}
	for _, page := range []string{jobPage, payPage} {
		for _, raw := range []string{"[x](javascript", "**shop**", "[click](http", "<b>"} {
			if strings.Contains(page, raw) {
				t.Fatalf("unescaped %q in page:\n%s", raw, page)
			}
		}
	}
	solvent(t, id)
}

// Lists the owner can grow are bounded.
func TestBoundedLists(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "lists", 1_000, 0, 0, 0, 0, "always", 0, 0)
	for i := 0; i < maxApprovers; i++ {
		AddApprover(cross(cur), id, testutils.TestAddress("approver-"+idStr(uint64(i))))
	}
	if !panics(func() { AddApprover(cross(cur), id, testutils.TestAddress("one-too-many")) }) {
		t.Fatal("approver list not bounded")
	}
	if !panics(func() { AddApprover(cross(cur), id, owner) }) {
		t.Fatal("owner added twice as approver")
	}
}

// Junk denoms sent to the realm do not change what Solvency reports.
func TestJunkDenomsIgnored(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(owner))
	id := OpenJob(cross(cur), "junk", 1_000, 0, 0, 0, 0, "never", 0, 0)
	testing.SetRealm(testing.NewUserRealm(owner))
	prepareFund(700)
	Fund(cross(cur), id)
	testing.SetOriginSend(nil)
	before, owedBefore := Solvency()
	for i := 0; i < 50; i++ {
		testing.IssueCoins(self, chain.Coins{{"junk" + idStr(uint64(i)), 1}})
	}
	bal, owed := Solvency()
	if bal != before || owed != owedBefore || !strings.Contains(Render(""), "Realm balance") {
		t.Fatalf("junk denoms changed solvency: %d/%d -> %d/%d", before, owedBefore, bal, owed)
	}
	solvent(t, id)
}

// panics reports whether f aborted. A panic inside a crossing call cannot
// be recovered; revive is the test builtin that catches it.
func panics(f func()) bool { return revive(f) != nil }
