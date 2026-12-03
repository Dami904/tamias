package policy

import "testing"

// The boundary burst that a fixed window allows: spend the whole cap one
// second before a boundary and again one second after. This window must
// refuse the second spend until a full window has passed since the first.
func TestNoBoundaryBurst(t *testing.T) {
	w := Window{Max: 100, Secs: 3600}
	first := int64(3599) // one second before a fixed window's boundary
	w.Recent = []Spend{{first, 100}}

	for _, now := range []int64{3600, 3601, 5000, first + 3599} {
		if d := w.check(now, 1); d.Reason != RateLimited {
			t.Fatalf("t=%d: second spend allowed (%q); burst is possible", now, d.Reason)
		}
	}
	if d := w.check(first+3600, 100); !d.OK() {
		t.Fatalf("a full window later the cap must be free again, got %q", d.Reason)
	}
}

// Brute force: replay many greedy spends and confirm no span of Secs
// seconds ever holds more than Max.
func TestNoSpanExceedsCap(t *testing.T) {
	const secs, max = 10, 7
	w := Window{Max: max, Secs: secs}
	var all []Spend
	for now := int64(0); now < 200; now++ {
		amt := int64(now%4 + 1)
		w.Recent = Prune(w.Recent, secs, now)
		if w.check(now, amt).OK() {
			w.Recent = append(w.Recent, Spend{now, amt})
			all = append(all, Spend{now, amt})
		}
	}
	if len(all) == 0 {
		t.Fatal("nothing was spent")
	}
	for start := int64(0); start < 200; start++ {
		var sum int64
		for _, s := range all {
			if s.At >= start && s.At < start+secs {
				sum += s.Amount
			}
		}
		if sum > max {
			t.Fatalf("span [%d,%d) holds %d > %d", start, start+secs, sum, max)
		}
	}
}

func TestCountLimit(t *testing.T) {
	w := Window{Secs: 60, MaxCount: 2, Recent: []Spend{{0, 1}, {1, 1}}}
	if w.check(59, 1).Reason != RateLimited {
		t.Fatal("third spend in the window must be refused")
	}
	if !w.check(60, 1).OK() {
		t.Fatal("after the first spend ages out, one more is allowed")
	}
}

func TestPruneDoesNotTouchInput(t *testing.T) {
	in := []Spend{{0, 1}, {50, 2}, {100, 3}}
	out := Prune(in, 60, 100)
	if len(out) != 2 || out[0].At != 50 || out[1].At != 100 {
		t.Fatalf("prune: %v", out)
	}
	if in[0].At != 0 || in[1].At != 50 || in[2].At != 100 {
		t.Fatalf("input changed: %v", in)
	}
}

// A rejected or expired reservation gives its room back (Bursar JV-05).
func TestReleaseGivesRoomBack(t *testing.T) {
	w := Window{Max: 100, Secs: 3600, Recent: []Spend{{10, 60}, {20, 40}}}
	if w.check(30, 1).OK() {
		t.Fatal("window is full")
	}
	var found bool
	w.Recent, found = Release(w.Recent, 20, 40)
	if !found || len(w.Recent) != 1 {
		t.Fatalf("release: found=%v left=%v", found, w.Recent)
	}
	if !w.check(30, 40).OK() {
		t.Fatal("released room must be usable again")
	}
	if _, found := Release(w.Recent, 999, 1); found {
		t.Fatal("releasing an unknown spend must report false")
	}
}

func TestRecount(t *testing.T) {
	w := Window{Max: 1000, Secs: 60, MaxCount: 256}

	// Still inside its own window: the hold becomes the spend, no double count.
	w.Recent = []Spend{{100, 600}}
	got, d := Recount(w, 100, 600, 130)
	if !d.OK() || len(got) != 1 || got[0] != (Spend{130, 600}) {
		t.Fatalf("live hold: %v %q", got, d.Reason)
	}

	// The hold aged out and 900 left since: 600 more must be refused.
	w.Recent = []Spend{{100, 600}, {170, 400}, {175, 500}}
	if got, d = Recount(w, 100, 600, 180); d.Reason != RateLimited || got != nil {
		t.Fatalf("late approval over the cap: %v %q", got, d.Reason)
	}
	if len(w.Recent) != 3 || w.Recent[0] != (Spend{100, 600}) {
		t.Fatalf("caller's list was changed on refusal: %v", w.Recent)
	}

	// Once those age out, it passes and counts at the approval time.
	got, d = Recount(w, 100, 600, 236)
	if !d.OK() || len(got) != 1 || got[0] != (Spend{236, 600}) {
		t.Fatalf("after the window: %v %q", got, d.Reason)
	}

	// The count limit applies as well.
	w = Window{Secs: 60, MaxCount: 1, Recent: []Spend{{10, 1}}}
	if _, d = Recount(w, 0, 5, 20); d.Reason != RateLimited {
		t.Fatalf("count: %q", d.Reason)
	}

	// No window: nothing to do.
	if _, d = Recount(Window{}, 0, 5, 20); !d.OK() {
		t.Fatalf("no window: %q", d.Reason)
	}
}
