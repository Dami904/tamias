package policy

import (
	"math"
	"testing"
)

// ok returns a request that passes every check: 100 in a job with budget
// 1000, deposit 1000, agent limit 500, per-payment cap 200, category budget
// 300, and a window of 400 per hour with 3 spends.
func ok() Request {
	return Request{
		Now:          10_000,
		Amount:       100,
		JobActive:    true,
		ExpiresAt:    20_000,
		AgentKnown:   true,
		Agent:        Limit{Max: 500},
		PayeeAllowed: true,
		PerTxCap:     200,
		HasCategory:  true,
		Category:     Limit{Max: 300},
		Budget:       Limit{Max: 1000},
		Deposited:    1000,
		Window:       Window{Max: 400, Secs: 3600, MaxCount: 3},
	}
}

func TestEvaluate(t *testing.T) {
	cases := []struct {
		name   string
		edit   func(r *Request)
		reason string
		max    int64
		left   int64
	}{
		{"all pass", func(r *Request) {}, "", 0, 0},
		{"paused or closed", func(r *Request) { r.JobActive = false }, JobNotActive, 0, 0},
		{"expired exactly at deadline", func(r *Request) { r.Now = r.ExpiresAt }, JobExpired, 0, 0},
		{"one second before deadline", func(r *Request) { r.Now = r.ExpiresAt - 1 }, "", 0, 0},
		{"no deadline", func(r *Request) { r.ExpiresAt = 0; r.Now = math.MaxInt64 - 1 }, "", 0, 0},
		{"stranger", func(r *Request) { r.AgentKnown = false }, AgentNotInJob, 0, 0},
		{"revoked", func(r *Request) { r.AgentRevoked = true }, AgentRevoked, 0, 0},
		{"zero amount", func(r *Request) { r.Amount = 0 }, InvalidAmount, 0, 0},
		{"negative amount", func(r *Request) { r.Amount = -5 }, InvalidAmount, 0, 0},
		{"payee not allowed", func(r *Request) { r.PayeeAllowed = false }, PayeeNotAllowed, 0, 0},
		{"over per-payment cap", func(r *Request) { r.Amount = 201 }, PerTxCapExceeded, 200, 200},
		{"exactly per-payment cap", func(r *Request) { r.Amount = 200; r.Window.Max = 0 }, "", 0, 0},
		{"no per-payment cap", func(r *Request) { r.PerTxCap = 0; r.Amount = 250 }, "", 0, 0},
		{"over agent limit", func(r *Request) { r.Agent.Used = 450 }, AgentLimitExceeded, 500, 50},
		{"agent limit exactly used up", func(r *Request) { r.Agent.Used = 400 }, "", 0, 0},
		{"helpers carved the agent's room", func(r *Request) { r.Agent = Limit{Max: 500, Used: 500} }, AgentLimitExceeded, 500, 0},
		{"over category", func(r *Request) { r.Category.Used = 250 }, CategoryBudgetExceeded, 300, 50},
		{"no category budget", func(r *Request) { r.HasCategory = false; r.Category = Limit{Max: 0, Used: 999} }, "", 0, 0},
		{"over job budget", func(r *Request) { r.Budget.Used = 950 }, JobBudgetExceeded, 1000, 50},
		{"underfunded", func(r *Request) { r.Deposited = 150; r.Budget.Used = 100 }, JobUnderfunded, 150, 50},
		{"nothing deposited", func(r *Request) { r.Deposited = 0 }, JobUnderfunded, 0, 0},
		{"rate: amount", func(r *Request) { r.Window.Recent = []Spend{{9_000, 350}} }, RateLimited, 400, 50},
		{"rate: count", func(r *Request) { r.Window.Recent = []Spend{{9_000, 1}, {9_001, 1}, {9_002, 1}} }, RateLimited, 3, 0},
		{"rate: old spends aged out", func(r *Request) { r.Window.Recent = []Spend{{6_400, 400}, {6_401, 1}, {6_402, 1}} }, "", 0, 0},
		{"rate: off", func(r *Request) { r.Window = Window{}; r.Amount = 200 }, "", 0, 0},
		// An attacker sends the largest possible amount. Nothing may overflow
		// into a pass.
		{"max int64 amount", func(r *Request) { r.Amount = math.MaxInt64; r.PerTxCap = 0 }, AgentLimitExceeded, 500, 500},
		{"max int64, no other limits", func(r *Request) {
			r.Amount = math.MaxInt64
			r.PerTxCap = 0
			r.Agent = Limit{Max: math.MaxInt64, Used: 1}
			r.HasCategory = false
		}, AgentLimitExceeded, math.MaxInt64, math.MaxInt64 - 1},
		// A corrupted Used above Max must refuse, never wrap around.
		{"used above max refuses", func(r *Request) { r.Budget.Used = 2000 }, JobBudgetExceeded, 1000, -1000},
	}
	for _, c := range cases {
		r := ok()
		c.edit(&r)
		d := Evaluate(r)
		if d.Reason != c.reason || d.Max != c.max || d.Left != c.left {
			t.Errorf("%s: got %q max=%d left=%d, want %q max=%d left=%d",
				c.name, d.Reason, d.Max, d.Left, c.reason, c.max, c.left)
		}
	}
}

// When a request breaks every rule, each fix reveals the next rule in order.
func TestOrder(t *testing.T) {
	r := Request{Now: 5, ExpiresAt: 5, Amount: -1, AgentRevoked: true, PerTxCap: 1,
		HasCategory: true, Window: Window{Max: 1, Secs: 10, Recent: []Spend{{4, 1}}}}
	fixes := []func(r *Request){
		func(r *Request) { r.JobActive = true },
		func(r *Request) { r.ExpiresAt = 0 },
		func(r *Request) { r.AgentKnown = true },
		func(r *Request) { r.AgentRevoked = false },
		func(r *Request) { r.Amount = 10 },
		func(r *Request) { r.PayeeAllowed = true },
		func(r *Request) { r.PerTxCap = 0 },
		func(r *Request) { r.Agent.Max = 10 },
		func(r *Request) { r.Category.Max = 10 },
		func(r *Request) { r.Budget.Max = 10 },
		func(r *Request) { r.Deposited = 10 },
		func(r *Request) { r.Window.Recent = nil; r.Window.Max = 10 },
	}
	codes := Codes()
	if len(codes) != len(fixes) {
		t.Fatalf("have %d checks, test covers %d", len(codes), len(fixes))
	}
	for i, fix := range fixes {
		if got := Evaluate(r).Reason; got != codes[i] {
			t.Fatalf("step %d: got %q, want %q", i, got, codes[i])
		}
		fix(&r)
	}
	if d := Evaluate(r); !d.OK() {
		t.Fatalf("after every fix: got %q", d.Reason)
	}
}

func TestExplainShowsEveryCheck(t *testing.T) {
	r := ok()
	r.PayeeAllowed = false
	r.Budget.Used = 950
	r.Deposited = 2000 // so only the budget rule fails, not funding too
	res := Explain(r)
	if len(res) != 12 {
		t.Fatalf("got %d results", len(res))
	}
	failed := map[string]bool{}
	for _, x := range res {
		if !x.Decision.OK() {
			failed[x.Code] = true
		}
	}
	if len(failed) != 2 || !failed[PayeeNotAllowed] || !failed[JobBudgetExceeded] {
		t.Fatalf("wrong failures: %v", failed)
	}
	if Evaluate(r).Reason != PayeeNotAllowed {
		t.Fatal("Evaluate must report the first failure")
	}
}

func TestNeedsApproval(t *testing.T) {
	cases := []struct {
		mode      string
		threshold int64
		amount    int64
		want      bool
	}{
		{ApproveNever, 0, 1_000_000, false},
		{ApproveAbove, 100, 100, false},
		{ApproveAbove, 100, 101, true},
		{ApproveAlways, 0, 1, true},
		{"", 0, 1, true},        // unknown mode fails closed
		{"bogus", 999, 1, true}, // unknown mode fails closed
	}
	for _, c := range cases {
		if got := NeedsApproval(c.mode, c.threshold, c.amount); got != c.want {
			t.Errorf("%q/%d/%d: got %v", c.mode, c.threshold, c.amount, got)
		}
	}
}
