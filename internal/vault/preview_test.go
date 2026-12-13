package vault

import "testing"

func TestDesktopPreviews(t *testing.T) {
	const dummy = "abcd12345678WXYZ"
	for _, value := range []string{"", dummy[:15], "abcd1234 678WXYZ", "abcd12345678WXY\n", "abcé12345678WXYZ", "abcd12345678WXY\x7f"} {
		if keyPreview(value) != "" {
			t.Fatal("unsafe preview")
		}
	}
	s := fixture(t)
	for _, kind := range []string{"api", "token", "pair", "login", "oauth"} {
		x := sample()
		x.Kind = kind
		x.Label = kind
		x.Fields = nil
		for _, name := range namesByKind[kind] {
			x.Fields = append(x.Fields, Field{name, dummy})
		}
		if _, err := s.Put(x); err != nil {
			t.Fatal(err)
		}
	}
	items := s.List()
	id := items[0].ID
	if hints := s.DesktopPreviews(); len(hints) != 1 || hints[id] != "abcd••••WXYZ" {
		t.Fatal("unexpected preview")
	}
	if err := s.Action(id, "archive"); err != nil {
		t.Fatal(err)
	}
	if len(s.DesktopPreviews()) != 0 {
		t.Fatal("archived preview")
	}
	if err := s.Action(id, "restore"); err != nil {
		t.Fatal(err)
	}
	if len(s.DesktopPreviews()) != 1 {
		t.Fatal("restore")
	}
	s.Lock()
	if len(s.DesktopPreviews()) != 0 {
		t.Fatal("locked preview")
	}
}
