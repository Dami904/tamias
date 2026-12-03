package policy

import (
	"strings"
	"testing"
)

func good() Params {
	return Params{Budget: 1000, PerTxCap: 100, WindowMax: 300, WindowSecs: 3600,
		WindowCount: 10, ApprovalMode: ApproveAbove, Threshold: 50}
}

func TestValidateParams(t *testing.T) {
	cases := []struct {
		name string
		edit func(p *Params)
		ok   bool
	}{
		{"good", func(p *Params) {}, true},
		{"zero budget", func(p *Params) { p.Budget = 0 }, false},
		{"negative cap", func(p *Params) { p.PerTxCap = -1 }, false},
		{"negative threshold", func(p *Params) { p.Threshold = -1 }, false},
		{"cap above budget", func(p *Params) { p.PerTxCap = 1001 }, false},
		// Bursar JV-08: a window cap below the per-payment cap blocks every
		// full-size payment forever.
		{"cap above window cap", func(p *Params) { p.WindowMax = 99 }, false},
		{"window cap without length", func(p *Params) { p.WindowSecs = 0 }, false},
		{"count without length", func(p *Params) { p.WindowMax = 0; p.WindowSecs = 0 }, false},
		{"no window at all", func(p *Params) { p.WindowMax, p.WindowSecs, p.WindowCount = 0, 0, 0 }, true},
		{"count above ceiling", func(p *Params) { p.WindowCount = MaxWindowCount + 1 }, false},
		{"empty mode", func(p *Params) { p.ApprovalMode = "" }, false},
		// Bursar JV-07: "above" with threshold 0 used to mean approve all.
		{"above with zero threshold", func(p *Params) { p.Threshold = 0 }, false},
		{"always", func(p *Params) { p.ApprovalMode = ApproveAlways; p.Threshold = 0 }, true},
		{"never", func(p *Params) { p.ApprovalMode = ApproveNever }, true},
	}
	for _, c := range cases {
		p := good()
		c.edit(&p)
		got := ValidateParams(p)
		if (got == "") != c.ok {
			t.Errorf("%s: got %q", c.name, got)
		}
		if got != "" && !strings.HasPrefix(got, BadParams) {
			t.Errorf("%s: code %q", c.name, got)
		}
	}
}

// Strict carving: siblings can never be promised more than the parent has.
func TestCarveSiblings(t *testing.T) {
	parent := Limit{Max: 100}
	if r := Carve(parent, 60, 2); r != "" {
		t.Fatal(r)
	}
	parent.Used += 60
	if r := Carve(parent, 41, 2); r != CarveTooLarge {
		t.Fatalf("second sibling over-commits: got %q", r)
	}
	if r := Carve(parent, 40, 2); r != "" {
		t.Fatal(r)
	}
	parent.Used += 40
	if r := Carve(parent, 1, 2); r != CarveTooLarge {
		t.Fatalf("parent fully carved: got %q", r)
	}
}

func TestCarveRules(t *testing.T) {
	p := Limit{Max: 100, Used: 30}
	cases := []struct {
		max   int64
		depth int
		want  string
	}{
		{70, 2, ""},
		{71, 2, CarveTooLarge},
		{10, MaxDepth, ""},
		{10, MaxDepth + 1, DepthExceeded},
		{0, 2, BadParams},
		{-5, 2, BadParams},
	}
	for _, c := range cases {
		got := Carve(p, c.max, c.depth)
		if !strings.HasPrefix(got, c.want) || (c.want == "" && got != "") {
			t.Errorf("carve %d depth %d: got %q want %q", c.max, c.depth, got, c.want)
		}
	}
}

func TestWindowFor(t *testing.T) {
	w := WindowFor(good(), []Spend{{1, 2}})
	if w.Max != 300 || w.Secs != 3600 || w.MaxCount != 10 || len(w.Recent) != 1 {
		t.Fatalf("%+v", w)
	}
	p := good()
	p.WindowCount = 0
	if w := WindowFor(p, nil); w.MaxCount != MaxWindowCount {
		t.Fatalf("no count set: got %d, want the ceiling", w.MaxCount)
	}
	p.WindowMax, p.WindowSecs = 0, 0
	if w := WindowFor(p, nil); w.Active() {
		t.Fatal("no window must stay off")
	}
}
